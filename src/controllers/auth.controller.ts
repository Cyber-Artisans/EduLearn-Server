import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { RequestHandler } from 'express'
import { User, defaultAvatar, toPublicUser } from '../models/User'
import { currentUser } from '../middleware/auth'
import { ApiError } from '../utils/ApiError'
import { ensureInstructorProfile } from '../services/instructorProfile'
import { signToken } from '../utils/jwt'
import { env } from '../config/env'
import { sendPasswordResetEmail } from '../services/mailer'
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validators'

const SALT_ROUNDS = 12

export const register: RequestHandler = async (req, res) => {
  const input = registerSchema.parse(req.body)

  if (await User.exists({ email: input.email })) {
    throw new ApiError(409, 'An account with that email already exists.')
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: await bcrypt.hash(input.password, SALT_ROUNDS),
    role: input.role,
    avatar: defaultAvatar(input.email),
  })

  // Instructors get a public profile (and an instructorId) right away.
  if (user.role === 'instructor') await ensureInstructorProfile(user)

  res.status(201).json({
    success: true,
    data: { user: toPublicUser(user), token: signToken(user.id, user.tokenVersion ?? 0) },
  })
}

export const login: RequestHandler = async (req, res) => {
  const { email, password } = loginSchema.parse(req.body)

  const user = await User.findOne({ email }).select('+password')
  const passwordOk = user ? await bcrypt.compare(password, user.password) : false

  // One generic message, so attackers can't tell which emails have accounts.
  if (!user || !passwordOk) {
    throw new ApiError(401, 'Invalid email or password.')
  }

  if (user.role === 'instructor') await ensureInstructorProfile(user)

  res.json({
    success: true,
    data: { user: toPublicUser(user), token: signToken(user.id, user.tokenVersion ?? 0) },
  })
}

export const me: RequestHandler = async (req, res) => {
  const user = currentUser(req)
  if (user.role === 'instructor') await ensureInstructorProfile(user)
  res.json({ success: true, data: { user: toPublicUser(user) } })
}

export const changePassword: RequestHandler = async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body)

  const user = await User.findById(currentUser(req).id).select('+password')
  if (!user) throw new ApiError(401, 'This account no longer exists.')

  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new ApiError(400, 'Current password is incorrect.', {
      currentPassword: ['Current password is incorrect.'],
    })
  }

  user.password = await bcrypt.hash(newPassword, SALT_ROUNDS)
  // Invalidate sessions on other devices; this device gets a fresh token.
  user.tokenVersion = (user.tokenVersion ?? 0) + 1
  await user.save()

  res.json({
    success: true,
    message: 'Password updated.',
    data: { token: signToken(user.id, user.tokenVersion) },
  })
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000 // 1 hour

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/**
 * Always answers with the same generic message, whether or not the email
 * has an account (and whether or not SMTP is configured), so the endpoint
 * can't be used to discover registered emails.
 */
export const forgotPassword: RequestHandler = async (req, res) => {
  const { email } = forgotPasswordSchema.parse(req.body)

  const user = await User.findOne({ email })
  if (user) {
    const token = randomBytes(32).toString('hex')
    // Only the hash is stored; requesting a new link invalidates the old one.
    user.passwordResetTokenHash = hashResetToken(token)
    user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS)
    await user.save()

    const clientUrl = env.CLIENT_URL.split(',')[0].trim().replace(/\/+$/, '')
    const resetUrl = `${clientUrl}/reset-password?token=${token}`
    try {
      await sendPasswordResetEmail(user.email, user.name, resetUrl)
    } catch (err) {
      // Never log the reset link/token, and never leak send failures.
      console.error('Failed to send password reset email:', err)
    }
  }

  res.json({
    success: true,
    message:
      'If an account exists for that email, a password reset link is on its way.',
  })
}

export const resetPassword: RequestHandler = async (req, res) => {
  const { token, password } = resetPasswordSchema.parse(req.body)

  const user = await User.findOne({
    passwordResetTokenHash: hashResetToken(token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt')

  if (!user) {
    throw new ApiError(
      400,
      'This reset link is invalid or has expired. Request a new one.',
    )
  }

  user.password = await bcrypt.hash(password, SALT_ROUNDS)
  user.passwordResetTokenHash = undefined
  user.passwordResetExpiresAt = undefined
  // Sign out every existing session now that the password changed.
  user.tokenVersion = (user.tokenVersion ?? 0) + 1
  await user.save()

  res.json({
    success: true,
    message: 'Password reset. You can now log in with your new password.',
  })
}

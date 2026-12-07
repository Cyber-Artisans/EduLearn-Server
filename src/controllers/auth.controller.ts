import bcrypt from 'bcryptjs'
import type { RequestHandler } from 'express'
import { User, defaultAvatar, toPublicUser } from '../models/User'
import { currentUser } from '../middleware/auth'
import { ApiError } from '../utils/ApiError'
import { signToken } from '../utils/jwt'
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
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

  res.status(201).json({
    success: true,
    data: { user: toPublicUser(user), token: signToken(user.id) },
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

  res.json({
    success: true,
    data: { user: toPublicUser(user), token: signToken(user.id) },
  })
}

export const me: RequestHandler = (req, res) => {
  res.json({ success: true, data: { user: toPublicUser(currentUser(req)) } })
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
  await user.save()

  res.json({ success: true, message: 'Password updated.' })
}

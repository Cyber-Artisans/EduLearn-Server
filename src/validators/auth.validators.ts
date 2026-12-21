import { z } from 'zod'

const email = z.string().trim().toLowerCase().email('Enter a valid email address.')

// bcrypt only uses the first 72 bytes of a password, so cap it there.
const newPassword = z
  .string()
  .min(6, 'Password must be at least 6 characters.')
  .max(72, 'Password must be at most 72 characters.')

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short.').max(80, 'Name is too long.'),
  email,
  password: newPassword,
  // Admin accounts can never be created through public registration.
  role: z.enum(['student', 'instructor']).default('student'),
})

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
})

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one.',
  })

export const forgotPasswordSchema = z.object({
  email,
})

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset token is required.'),
  password: newPassword,
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short.').max(80).optional(),
  bio: z.string().trim().max(500, 'Bio must be at most 500 characters.').optional(),
  avatar: z
    .union([
      z.literal(''),
      z
        .string()
        .trim()
        .url('Avatar must be a valid URL.')
        .regex(/^https?:\/\//, 'Avatar must start with http:// or https://'),
    ])
    .optional(),
})

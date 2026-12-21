import { Router } from 'express'
import {
  changePassword,
  forgotPassword,
  login,
  me,
  register,
  resetPassword,
} from '../controllers/auth.controller'
import { authenticate } from '../middleware/auth'
import { authLimiter, passwordResetLimiter } from '../middleware/rateLimit'

export const authRouter = Router()

authRouter.post('/register', authLimiter, register)
authRouter.post('/login', authLimiter, login)
authRouter.post('/forgot-password', passwordResetLimiter, forgotPassword)
authRouter.post('/reset-password', passwordResetLimiter, resetPassword)
authRouter.get('/me', authenticate, me)
authRouter.patch('/password', authenticate, changePassword)

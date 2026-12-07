import { Router } from 'express'
import { changePassword, login, me, register } from '../controllers/auth.controller'
import { authenticate } from '../middleware/auth'
import { authLimiter } from '../middleware/rateLimit'

export const authRouter = Router()

authRouter.post('/register', authLimiter, register)
authRouter.post('/login', authLimiter, login)
authRouter.get('/me', authenticate, me)
authRouter.patch('/password', authenticate, changePassword)

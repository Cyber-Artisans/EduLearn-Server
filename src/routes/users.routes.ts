import { Router } from 'express'
import { updateMe } from '../controllers/users.controller'
import { authenticate } from '../middleware/auth'

export const usersRouter = Router()

usersRouter.patch('/me', authenticate, updateMe)

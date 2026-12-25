import { Router } from 'express'
import { assistantChat } from '../controllers/assistant.controller'
import { assistantLimiter } from '../middleware/rateLimit'

export const assistantRouter = Router()

assistantRouter.post('/chat', assistantLimiter, assistantChat)

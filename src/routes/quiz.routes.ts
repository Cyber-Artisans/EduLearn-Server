import { Router } from 'express'
import {
  getQuizForTaking,
  listMyAttempts,
  submitAttempt,
} from '../controllers/quiz.controller'
import { authenticate } from '../middleware/auth'

export const quizRouter = Router()

quizRouter.use(authenticate)

// "attempts/me" must come before "/:quizId" so it is not read as a quiz id.
quizRouter.get('/attempts/me', listMyAttempts)
quizRouter.get('/:quizId', getQuizForTaking)
quizRouter.post('/:quizId/attempts', submitAttempt)

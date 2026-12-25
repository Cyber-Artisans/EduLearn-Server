import { Router } from 'express'
import mongoose from 'mongoose'
import { assistantRouter } from './assistant.routes'
import { authRouter } from './auth.routes'
import { categoryRouter } from './category.routes'
import { certificateRouter } from './certificate.routes'
import { courseRouter } from './course.routes'
import { enrollmentRouter } from './enrollment.routes'
import { instructorRouter } from './instructor.routes'
import { quizRouter } from './quiz.routes'
import { reviewRouter } from './review.routes'
import { getSiteContent, getStats } from '../controllers/site.controller'
import { usersRouter } from './users.routes'

export const apiRouter = Router()

apiRouter.get('/health', (_req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting']
  res.json({
    success: true,
    service: 'edulearn-server',
    uptimeSeconds: Math.round(process.uptime()),
    database: states[mongoose.connection.readyState] ?? 'unknown',
  })
})

apiRouter.use('/assistant', assistantRouter)
apiRouter.use('/auth', authRouter)
apiRouter.use('/users', usersRouter)
apiRouter.use('/categories', categoryRouter)
apiRouter.use('/instructors', instructorRouter)
apiRouter.use('/courses', courseRouter)
apiRouter.use('/enrollments', enrollmentRouter)
apiRouter.use('/quizzes', quizRouter)
apiRouter.use('/certificates', certificateRouter)
apiRouter.use('/reviews', reviewRouter)
apiRouter.get('/stats', getStats)
apiRouter.get('/content', getSiteContent)


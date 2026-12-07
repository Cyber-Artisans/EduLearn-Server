import { Router } from 'express'
import mongoose from 'mongoose'
import { authRouter } from './auth.routes'
<<<<<<< HEAD
<<<<<<< HEAD
=======
=======
>>>>>>> origin/Branch-Irfan
import { categoryRouter } from './category.routes'
import { certificateRouter } from './certificate.routes'
import { courseRouter } from './course.routes'
import { enrollmentRouter } from './enrollment.routes'
import { instructorRouter } from './instructor.routes'
import { quizRouter } from './quiz.routes'
<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan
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

apiRouter.use('/auth', authRouter)
apiRouter.use('/users', usersRouter)
<<<<<<< HEAD
<<<<<<< HEAD

// Next: apiRouter.use('/courses', courseRouter)
=======
=======
>>>>>>> origin/Branch-Irfan
apiRouter.use('/categories', categoryRouter)
apiRouter.use('/instructors', instructorRouter)
apiRouter.use('/courses', courseRouter)
apiRouter.use('/enrollments', enrollmentRouter)
apiRouter.use('/quizzes', quizRouter)
apiRouter.use('/certificates', certificateRouter)

<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan

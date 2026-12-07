import { Router } from 'express'
import mongoose from 'mongoose'
import { authRouter } from './auth.routes'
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

// Next: apiRouter.use('/courses', courseRouter)

import { Router } from 'express'
import mongoose from 'mongoose'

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

// Feature routers get mounted here as they are built, e.g.:
// apiRouter.use('/auth', authRouter)
// apiRouter.use('/courses', courseRouter)

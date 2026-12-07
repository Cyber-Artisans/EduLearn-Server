import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import morgan from 'morgan'
import { env } from './config/env'
import { errorHandler, notFound } from './middleware/errorHandler'
import { apiRouter } from './routes'

export function createApp() {
  const app = express()

  // Behind a hosting proxy (Render, Railway, Vercel...) so rate limiting sees real client IPs.
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1)

  const allowedOrigins = env.CLIENT_URL.split(',').map((o) => o.trim())

  app.use(helmet())
  app.use(cors({ origin: allowedOrigins, credentials: true }))
  app.use(express.json({ limit: '1mb' }))

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'))
  }

  app.use('/api', apiRouter)

  app.use(notFound)
  app.use(errorHandler)

  return app
}

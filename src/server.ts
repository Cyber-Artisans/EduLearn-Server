import { createApp } from './app'
import { connectDB, disconnectDB } from './config/db'
import { env } from './config/env'
import { isVideoConfigured } from './services/cloudinary'

async function main() {
  await connectDB()

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    console.log(`EduLearn API running on http://localhost:${env.PORT}/api`)
    console.log(
      isVideoConfigured()
        ? 'Video uploads: enabled (Cloudinary)'
        : 'Video uploads: OFF (add CLOUDINARY_* settings to .env to enable)',
    )
  })

  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down...`)
    server.close(async () => {
      await disconnectDB()
      process.exit(0)
    })
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason)
})

main().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})

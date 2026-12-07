import { createApp } from './app'
import { connectDB, disconnectDB } from './config/db'
import { env } from './config/env'
<<<<<<< HEAD
<<<<<<< HEAD
=======
import { isVideoConfigured } from './services/cloudinary'
>>>>>>> origin/Branch-Rafew
=======
import { isVideoConfigured } from './services/cloudinary'
>>>>>>> origin/Branch-Irfan

async function main() {
  await connectDB()

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    console.log(`EduLearn API running on http://localhost:${env.PORT}/api`)
<<<<<<< HEAD
<<<<<<< HEAD
=======
=======
>>>>>>> origin/Branch-Irfan
    console.log(
      isVideoConfigured()
        ? 'Video uploads: enabled (Cloudinary)'
        : 'Video uploads: OFF (add CLOUDINARY_* settings to .env to enable)',
    )
<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan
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

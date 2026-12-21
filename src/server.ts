import { createApp } from './app'
import { connectDB, disconnectDB } from './config/db'
import { env } from './config/env'
import { ensureSeededContentOnStartup } from './seed/content'
import { isVideoConfigured } from './services/cloudinary'
import { isEmailConfigured } from './services/mailer'

async function main() {
  await connectDB()

  // Populate reviews/site content on first boot and repair course figures.
  // A seeding failure must not take the API down, so log and continue.
  try {
    await ensureSeededContentOnStartup(env.SEED_CONTENT_ON_START)
  } catch (err) {
    console.error('Startup content seeding failed (continuing):', err)
  }

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    console.log(`EduLearn API running on http://localhost:${env.PORT}/api`)
    console.log(
      isVideoConfigured()
        ? 'Video uploads: enabled (Cloudinary)'
        : 'Video uploads: OFF (add CLOUDINARY_* settings to .env to enable)',
    )
    console.log(
      isEmailConfigured()
        ? 'Password reset emails: enabled (SMTP)'
        : 'Password reset emails: OFF (add SMTP_HOST and EMAIL_FROM to .env to enable)',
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

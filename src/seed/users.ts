import bcrypt from 'bcryptjs'
import { connectDB, disconnectDB } from '../config/db'
import { env } from '../config/env'
import { User } from '../models/User'

// Same demo accounts the frontend login page advertises.
const DEMO_PASSWORD = 'password123'

const demoUsers = [
  {
    name: 'Alex Morgan',
    email: 'student@edulearn.dev',
    role: 'student',
    avatar: 'https://i.pravatar.cc/200?img=12',
    bio: 'Lifelong learner. Currently exploring React and data science.',
  },
  {
    name: 'Sarah Chen',
    email: 'instructor@edulearn.dev',
    role: 'instructor',
    avatar: 'https://i.pravatar.cc/200?img=47',
    bio: 'Senior frontend engineer. Teaching React, TypeScript, and design systems.',
  },
] as const

async function main() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to create demo accounts in production.')
    process.exit(1)
  }

  await connectDB()
  const password = await bcrypt.hash(DEMO_PASSWORD, 12)

  for (const demo of demoUsers) {
    if (await User.exists({ email: demo.email })) {
      console.log(`Skipped (already exists): ${demo.email}`)
      continue
    }
    await User.create({ ...demo, password })
    console.log(`Created: ${demo.email}`)
  }

  await disconnectDB()
}

main().catch((err) => {
  console.error('Seeding failed:', err)
  process.exit(1)
})

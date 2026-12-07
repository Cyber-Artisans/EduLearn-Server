import 'dotenv/config'
import { z } from 'zod'

<<<<<<< HEAD
<<<<<<< HEAD
=======
=======
>>>>>>> origin/Branch-Irfan
// A blank line in .env (e.g. `CLOUDINARY_API_KEY=`) counts as "not set".
const optionalText = z
  .string()
  .optional()
  .transform((v) => v?.trim() || undefined)

<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(7),
<<<<<<< HEAD
<<<<<<< HEAD
=======
=======
>>>>>>> origin/Branch-Irfan
  // Optional: without these the site works, but video uploads are switched off.
  CLOUDINARY_CLOUD_NAME: optionalText,
  CLOUDINARY_API_KEY: optionalText,
  CLOUDINARY_API_SECRET: optionalText,
<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data

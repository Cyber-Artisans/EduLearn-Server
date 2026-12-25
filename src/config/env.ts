import 'dotenv/config'
import { z } from 'zod'

// A blank line in .env (e.g. `CLOUDINARY_API_KEY=`) counts as "not set".
const optionalText = z
  .string()
  .optional()
  .transform((v) => v?.trim() || undefined)

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(7),
  // Seed missing site content/reviews on startup (insert-only).
  // Set to "false" to disable; course figures are still recomputed.
  SEED_CONTENT_ON_START: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Optional: without these the site works, but video uploads are switched off.
  // Optional: SMTP for password-reset emails. Without SMTP_HOST + EMAIL_FROM
  // the API still accepts reset requests but no email is sent (logged server-side).
  SMTP_HOST: optionalText,
  SMTP_PORT: z.coerce.number().int().positive().max(65535).optional(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  SMTP_USER: optionalText,
  SMTP_PASS: optionalText,
  EMAIL_FROM: optionalText,
  // Optional: Gemini for the EduLearn Assistant. Without it the assistant
  // still answers from the real catalog with its built-in fallback.
  GEMINI_API_KEY: optionalText,
  GEMINI_MODEL: optionalText,
  CLOUDINARY_CLOUD_NAME: optionalText,
  CLOUDINARY_API_KEY: optionalText,
  CLOUDINARY_API_SECRET: optionalText,
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data

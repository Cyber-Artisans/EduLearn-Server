import rateLimit from 'express-rate-limit'
import { env } from '../config/env'

/** Slows down password-guessing on login and registration. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 20 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many attempts. Please try again in a few minutes.',
  },
})

/** Limits the public certificate check, so codes can't be brute-forced. */
export const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 60 : 500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many checks. Please try again in a few minutes.',
  },
})

/** Limits the public EduLearn Assistant chat (protects the Gemini quota). */
export const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 30 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many assistant messages. Please wait a few minutes and try again.',
  },
})

/** Stricter limit for password-reset requests/resets, keyed by IP + email. */
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'production' ? 5 : 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const ip = req.ip ?? ''
    // Group IPv6 addresses by /64 so rotating suffixes can't dodge the limit.
    const ipKey = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip
    return `${ipKey}:${email}`
  },
  message: {
    success: false,
    message: 'Too many password reset attempts. Please try again in a few minutes.',
  },
})

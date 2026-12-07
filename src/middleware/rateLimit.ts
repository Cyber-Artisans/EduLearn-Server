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
<<<<<<< HEAD
<<<<<<< HEAD
=======
=======
>>>>>>> origin/Branch-Irfan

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
<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan

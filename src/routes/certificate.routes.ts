import { Router } from 'express'
import {
  listMyCertificates,
  verifyCertificate,
} from '../controllers/certificate.controller'
import { authenticate } from '../middleware/auth'
import { verifyLimiter } from '../middleware/rateLimit'

export const certificateRouter = Router()

// Public, rate-limited so codes can't be guessed in bulk.
certificateRouter.get('/verify/:code', verifyLimiter, verifyCertificate)

certificateRouter.get('/me', authenticate, listMyCertificates)

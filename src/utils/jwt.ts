import jwt from 'jsonwebtoken'
import { env } from '../config/env'

const SECONDS_PER_DAY = 60 * 60 * 24

export function signToken(userId: string, tokenVersion = 0): string {
  return jwt.sign({ tv: tokenVersion }, env.JWT_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN_DAYS * SECONDS_PER_DAY,
  })
}

/**
 * Returns the user id and token version stored in the token.
 * Throws if the token is invalid or expired. Tokens issued before
 * tokenVersion existed carry no `tv` claim and count as version 0.
 */
export function verifyToken(token: string): { userId: string; tokenVersion: number } {
  const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })
  if (typeof decoded === 'string' || !decoded.sub) {
    throw new Error('Invalid token payload')
  }
  return {
    userId: decoded.sub,
    tokenVersion: typeof decoded.tv === 'number' ? decoded.tv : 0,
  }
}

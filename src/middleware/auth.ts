import type { Request, RequestHandler } from 'express'
import { User, type Role, type UserDoc } from '../models/User'
import { ApiError } from '../utils/ApiError'
import { verifyToken } from '../utils/jwt'

/** Requires a valid `Authorization: Bearer <token>` header and loads the user. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required.')
  }

  let claims: { userId: string; tokenVersion: number }
  try {
    claims = verifyToken(header.slice(7).trim())
  } catch {
    throw new ApiError(401, 'Your session has expired. Please log in again.')
  }

  // Load the user on every request so deleted accounts and role changes take effect immediately.
  const user = await User.findById(claims.userId)
  if (!user) throw new ApiError(401, 'This account no longer exists.')
  // Password reset/change bumps tokenVersion, invalidating older sessions.
  if ((user.tokenVersion ?? 0) !== claims.tokenVersion) {
    throw new ApiError(401, 'Your session has expired. Please log in again.')
  }

  req.user = user
  next()
}

/**
 * For public pages that show more to logged-in users (e.g. a course's lessons).
 * A missing, invalid or expired token simply means "guest" - it never fails the request.
 */
export const optionalAuthenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) {
    try {
      const claims = verifyToken(header.slice(7).trim())
      const user = await User.findById(claims.userId)
      if (user && (user.tokenVersion ?? 0) === claims.tokenVersion) req.user = user
    } catch {
      // treat as a guest
    }
  }
  next()
}

/** Use after `authenticate`: allows only the listed roles. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new ApiError(401, 'Authentication required.')
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, 'You do not have permission to do that.')
    }
    next()
  }
}

/** The logged-in user for a route that sits behind `authenticate`. */
export function currentUser(req: Request): UserDoc {
  if (!req.user) throw new ApiError(401, 'Authentication required.')
  return req.user
}

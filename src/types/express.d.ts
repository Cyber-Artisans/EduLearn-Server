import type { UserDoc } from '../models/User'

declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware on protected routes. */
      user?: UserDoc
    }
  }
}

export {}

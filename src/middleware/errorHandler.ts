import type { ErrorRequestHandler, RequestHandler } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'
import { env } from '../config/env'
import { ApiError } from '../utils/ApiError'

export const notFound: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`))
}

// Express recognises error handlers by their 4-argument signature,
// so `_next` must stay even though it is unused.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let status = 500
  let message = 'Something went wrong on our side.'
  let details: unknown

  if (err instanceof ApiError) {
    status = err.statusCode
    message = err.message
    details = err.details
  } else if (err instanceof ZodError) {
    status = 400
<<<<<<< HEAD
<<<<<<< HEAD
    message = 'Validation failed.'
    details = err.flatten().fieldErrors
=======
=======
>>>>>>> origin/Branch-Irfan
    const { fieldErrors, formErrors } = err.flatten()
    // formErrors are problems with the request as a whole, not one named field.
    message = formErrors[0] ? `Invalid request: ${formErrors[0]}` : 'Validation failed.'
    details = fieldErrors
<<<<<<< HEAD
>>>>>>> origin/Branch-Rafew
=======
>>>>>>> origin/Branch-Irfan
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400
    message = 'Validation failed.'
    details = Object.fromEntries(
      Object.entries(err.errors).map(([field, e]) => [field, e.message]),
    )
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400
    message = `Invalid ${err.path}.`
  } else if ((err as { code?: number }).code === 11000) {
    status = 409
    message = 'A record with that value already exists.'
  }

  if (status === 500) console.error(err)

  res.status(status).json({
    success: false,
    message,
    ...(details !== undefined && { details }),
    ...(env.NODE_ENV === 'development' && status === 500 && {
      stack: (err as Error).stack,
    }),
  })
}

import type { RequestHandler } from 'express'

/** Forwards rejected async route-handler promises to Express 4 error middleware. */
export function asyncHandler(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

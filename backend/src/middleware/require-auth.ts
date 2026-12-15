import type { Request, Response, NextFunction } from 'express'
import { User } from '../models/User.js'
import { asyncHandler } from './async-handler.js'

export const requireAuth = asyncHandler(async (
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const userId = req.session.userId
  if (!userId) {
    res.status(401).json({ error: 'Authentification requise.' })
    return
  }

  // A deleted account must not retain access through an old, still-valid cookie.
  const exists = await User.exists({ _id: userId })
  if (!exists) {
    req.session.destroy(() => undefined)
    res.status(401).json({ error: 'Session invalide.' })
    return
  }

  _next()
})

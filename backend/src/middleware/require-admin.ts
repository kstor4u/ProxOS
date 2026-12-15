import type { NextFunction, Request, Response } from 'express'
import { User } from '../models/User.js'
import { asyncHandler } from './async-handler.js'

/**
 * Re-checks the persisted role on every privileged request so a role change
 * takes effect immediately and a stale session cannot retain admin access.
 */
export const requireAdmin = asyncHandler(async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.session.userId) {
    res.status(401).json({ error: 'Authentification requise.' })
    return
  }

  const user = await User.findById(req.session.userId).select('role').exec()
  if (!user) {
    res.status(401).json({ error: 'Session invalide.' })
    return
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Droits administrateur requis.' })
    return
  }

  next()
})

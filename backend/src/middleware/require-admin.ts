import type { NextFunction, Request, Response } from 'express'
import { User } from '../models/User.js'
import { asyncHandler } from './async-handler.js'

/**
 * Re-checks both persisted role and session version on every privileged request.
 * A role change therefore invalidates all sessions created before that change.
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

  const user = await User.findById(req.session.userId).select('role sessionVersion').exec()
  if (!user || (req.session.sessionVersion ?? 0) !== user.sessionVersion) {
    req.session.destroy(() => undefined)
    res.clearCookie('proxos.sid', { httpOnly: true, sameSite: 'strict', path: '/' })
    res.status(401).json({ error: 'Session invalide.' })
    return
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Droits administrateur requis.' })
    return
  }

  next()
})

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/async-handler.js'
import { requireAdmin } from '../middleware/require-admin.js'
import { AuditLog } from '../models/AuditLog.js'

export const auditRouter = Router()
auditRouter.use(requireAdmin)

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict()

auditRouter.get('/', asyncHandler(async (req, res) => {
  const parsed = querySchema.safeParse(req.query)
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres de pagination invalides.' })
    return
  }

  const { page, limit } = parsed.data
  const [events, total] = await Promise.all([
    AuditLog.find({})
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('actorId actorEmail action targetType targetId targetLabel details ipAddress createdAt')
      .lean(),
    AuditLog.countDocuments({}),
  ])

  res.setHeader('Cache-Control', 'no-store')
  res.json({
    events: events.map((event) => ({
      id: String(event._id),
      actorId: event.actorId,
      actorEmail: event.actorEmail,
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      targetLabel: event.targetLabel,
      details: event.details,
      ipAddress: event.ipAddress,
      createdAt: event.createdAt,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  })
}))

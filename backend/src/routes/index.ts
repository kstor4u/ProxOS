import { Router } from 'express'
import { healthRouter } from './health.js'
import { authRouter } from './auth.js'
import { proxmoxRouter } from './proxmox.js'\nimport { proxmoxSnapshotsRouter } from './proxmox-snapshots.js'
import { usersRouter } from './users.js'
import { auditRouter } from './audit.js'

export const apiRouter = Router()
apiRouter.use('/health', healthRouter)
apiRouter.use('/auth', authRouter)
apiRouter.use('/proxmox', proxmoxRouter)\napiRouter.use('/proxmox', proxmoxSnapshotsRouter)
apiRouter.use('/users', usersRouter)
apiRouter.use('/audit', auditRouter)

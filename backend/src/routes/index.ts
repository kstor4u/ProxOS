import { Router } from 'express'
import { healthRouter } from './health.js'
import { authRouter } from './auth.js'
import { proxmoxRouter } from './proxmox.js'
import { usersRouter } from './users.js'

export const apiRouter = Router()
apiRouter.use('/health', healthRouter)
apiRouter.use('/auth', authRouter)
apiRouter.use('/proxmox', proxmoxRouter)
apiRouter.use('/users', usersRouter)

import { Router } from 'express'
import { healthRouter } from './health.js'
import { proxmoxRouter } from './proxmox.js'

export const apiRouter = Router()
apiRouter.use('/health', healthRouter)
apiRouter.use('/proxmox', proxmoxRouter)

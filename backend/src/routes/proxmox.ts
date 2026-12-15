import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { requireAuth } from '../middleware/require-auth.js'
import { ProxmoxApiError, ProxmoxClient } from '../services/proxmox/client.js'

export const proxmoxRouter = Router()
proxmoxRouter.use(requireAuth)

const testConnectionSchema = z.object({
  baseUrl: z.string().url().max(512),
  username: z.string().min(1).max(128),
  tokenId: z.string().min(1).max(128),
  tokenSecret: z.string().min(1).max(512),
}).strict()

proxmoxRouter.post('/test-connection', async (req, res) => {
  if (!env.PROXMOX_TEST_ENDPOINT_ENABLED) {
    res.status(404).json({ error: 'Test de connexion désactivé dans la configuration.' })
    return
  }

  const parsed = testConnectionSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres de connexion invalides.' })
    return
  }

  try {
    const client = new ProxmoxClient(parsed.data)
    const [version, nodes] = await Promise.all([client.getVersion(), client.getNodes()])
    res.json({
      connected: true,
      version: version.version,
      release: version.release,
      nodes: nodes.map(({ node, status, cpu, maxcpu, mem, maxmem }) => ({
        node, status, cpu, maxcpu, mem, maxmem,
      })),
    })
  } catch (error) {
    const message = error instanceof ProxmoxApiError
      ? error.message
      : 'Échec du test de connexion Proxmox.'
    res.status(502).json({ error: message })
  }
})

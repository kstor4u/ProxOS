import 'dotenv/config'
import { z } from 'zod'
import { isValidIpv4Cidr } from '../services/proxmox/target.js'

export const MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/proxos'),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must contain at least 32 characters.'),
  // Rolling sessions are deliberately capped at seven days.
  SESSION_MAX_AGE_MS: z.coerce.number().int().positive().max(MAX_SESSION_AGE_MS).default(86_400_000),
  BOOTSTRAP_ADMIN_ENABLED: z.string().default('false').transform((value) => value === 'true'),
  PROXMOX_TEST_ENDPOINT_ENABLED: z.string().default('false').transform((value) => value === 'true'),
  PROXMOX_ALLOWED_CIDRS: z.string().default('').transform((value) =>
    value.split(',').map((cidr) => cidr.trim()).filter(Boolean),
  ).refine((cidrs) => cidrs.every(isValidIpv4Cidr), 'PROXMOX_ALLOWED_CIDRS must contain valid IPv4 CIDR ranges.'),
})

export const env = envSchema.parse(process.env)

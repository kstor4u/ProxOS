import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/proxos'),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must contain at least 32 characters.'),
  SESSION_MAX_AGE_MS: z.coerce.number().int().positive().default(86_400_000),
  BOOTSTRAP_ADMIN_ENABLED: z.string().default('false').transform((value) => value === 'true'),
  PROXMOX_TEST_ENDPOINT_ENABLED: z.string().default('false').transform((value) => value === 'true'),
})

export const env = envSchema.parse(process.env)

import { config } from 'dotenv'
import { z } from 'zod'

config({ quiet: true })

const DEFAULT_DATABASE_URL = 'postgresql://gbm:gbm@127.0.0.1:5433/gbm_core'

const envSchema = z.object({
  DATABASE_URL: z
    .url()
    .refine(
      (value) => value.startsWith('postgresql://') || value.startsWith('postgres://'),
      'DATABASE_URL must point to PostgreSQL'
    )
    .default(DEFAULT_DATABASE_URL),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // Required by the auth and seed slices, validated here when present.
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  SEED_ADMIN_USERNAME: z
    .string()
    .regex(/^[a-z0-9._]{3,30}$/)
    .optional(),
  SEED_ADMIN_PASSWORD: z.string().min(8).max(128).optional(),
  SEED_ADMIN_NAME: z.string().min(2).max(80).optional()
})

export type Env = z.infer<typeof envSchema>

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source)

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ')

    throw new Error(`Invalid environment configuration: ${details}`)
  }

  return result.data
}

let cachedEnv: Env | undefined

export function loadEnv(): Env {
  cachedEnv ??= parseEnv(process.env)

  return cachedEnv
}

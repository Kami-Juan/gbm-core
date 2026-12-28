// CLI entry for `npm run db:seed`. The app never runs this.
import { parseArgs } from 'node:util'

import { loadEnv } from '../../platform/env'
import { createLogger } from '../../platform/logger'
import { errorMessage } from '../../platform/redaction'
import { connectDatabase } from '../client'
import { assertMigrated } from '../readiness'
import { runSeed, type SeedOutcome } from './run-seed'

const MESSAGES: Record<SeedOutcome['admin'], string> = {
  created: 'Seeded Admin creado',
  'password-reset': 'Contraseña restablecida para el Seeded Admin',
  unchanged: 'El Seeded Admin ya existe; no se cambió nada'
}

function requireSeedEnv() {
  const env = loadEnv()
  const { BETTER_AUTH_SECRET, SEED_ADMIN_USERNAME, SEED_ADMIN_PASSWORD, SEED_ADMIN_NAME } = env

  if (!BETTER_AUTH_SECRET || !SEED_ADMIN_USERNAME || !SEED_ADMIN_PASSWORD || !SEED_ADMIN_NAME) {
    const missing = Object.entries({
      BETTER_AUTH_SECRET,
      SEED_ADMIN_USERNAME,
      SEED_ADMIN_PASSWORD,
      SEED_ADMIN_NAME
    })
      .filter(([, value]) => !value)
      .map(([name]) => name)

    throw new Error(`Faltan variables de entorno para el seed: ${missing.join(', ')}.`)
  }

  return {
    databaseUrl: env.DATABASE_URL,
    secret: BETTER_AUTH_SECRET,
    username: SEED_ADMIN_USERNAME,
    password: SEED_ADMIN_PASSWORD,
    name: SEED_ADMIN_NAME
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { 'reset-admin-password': { type: 'boolean' } } })
  const { databaseUrl, ...input } = requireSeedEnv()
  const logger = createLogger({ LOG_LEVEL: 'silent' })
  const database = await connectDatabase(databaseUrl, logger)

  try {
    await assertMigrated(database.db)

    const outcome = await runSeed(database.db, {
      ...input,
      logger: createLogger({ LOG_LEVEL: 'error' }),
      resetAdminPassword: values['reset-admin-password'] ?? false
    })

    console.log(`${MESSAGES[outcome.admin]}: ${outcome.username}`)
  } finally {
    await database.close()
  }
}

main().catch((error: unknown) => {
  console.error(`El seed falló: ${errorMessage(error)}`)
  process.exitCode = 1
})

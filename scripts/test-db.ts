import { config } from 'dotenv'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import type { TestProject } from 'vitest/node'

config({ quiet: true })

const DEFAULT_TEST_DATABASE_URL = 'postgresql://gbm:gbm@127.0.0.1:5433/gbm_core_test'

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabaseUrl: string
  }
}

async function createDatabaseIfMissing(url: URL, name: string): Promise<void> {
  const maintenanceUrl = new URL(url)
  maintenanceUrl.pathname = '/postgres'

  const client = new Client({ connectionString: maintenanceUrl.href })

  try {
    await client.connect()
  } catch (error) {
    throw new Error(
      `Los tests no pudieron conectar a PostgreSQL en ${url.host}. ` +
        'Ejecuta npm run db:up o revisa TEST_DATABASE_URL.',
      { cause: error }
    )
  }

  try {
    const existing = await client.query('select 1 from pg_database where datname = $1', [name])

    if (existing.rowCount === 0) {
      await client.query(`create database ${client.escapeIdentifier(name)}`)
    }
  } finally {
    await client.end()
  }
}

// Vitest global setup: creates the test database if needed and migrates it once.
export default async function setup(project: TestProject): Promise<void> {
  const url = new URL(process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL)
  const name = decodeURIComponent(url.pathname.slice(1))

  // Tests write to this database freely, so never point them at real data.
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_DATABASE_URL must name a database ending in "_test", got "${name}"`)
  }

  await createDatabaseIfMissing(url, name)

  const client = new Client({ connectionString: url.href })
  await client.connect()

  try {
    await migrate(drizzle(client), { migrationsFolder: 'src/main/db/migrations' })
  } finally {
    await client.end()
  }

  project.provide('testDatabaseUrl', url.href)
}

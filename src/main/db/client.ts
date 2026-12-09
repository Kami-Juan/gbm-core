import { sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import type { Logger } from 'pino'

export type DbClient = NodePgDatabase

export type Database = {
  db: DbClient
  close: () => Promise<void>
}

export function createDatabase(url: string, logger: Logger): Database {
  const pool = new Pool({ connectionString: url, connectionTimeoutMillis: 5000 })

  // Without a listener, a dropped idle connection would crash the main process.
  pool.on('error', (error) => logger.error({ err: error }, 'idle database connection failed'))

  return { db: drizzle(pool), close: () => pool.end() }
}

// Opens the pool and proves PostgreSQL answers, so boot fails early and clearly.
export async function connectDatabase(url: string, logger: Logger): Promise<Database> {
  const database = createDatabase(url, logger)

  try {
    await database.db.execute(sql`select 1`)
  } catch (error) {
    await database.close()

    const { host, pathname } = new URL(url)

    throw new Error(
      `No se pudo conectar a PostgreSQL en ${host}${pathname}. ` +
        'Verifica que esté en ejecución (npm run db:up) y que DATABASE_URL sea correcto.',
      { cause: error }
    )
  }

  return database
}

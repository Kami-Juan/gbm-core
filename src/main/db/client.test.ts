import { sql } from 'drizzle-orm'
import { pino } from 'pino'
import { describe, expect, inject, it } from 'vitest'

import { connectDatabase } from './client'

const logger = pino({ level: 'silent' })

describe('connectDatabase', () => {
  it('returns a usable database when PostgreSQL answers', async () => {
    const database = await connectDatabase(inject('testDatabaseUrl'), logger)

    const result = await database.db.execute(sql`select 1 as one`)
    await database.close()

    expect(result.rows).toEqual([{ one: 1 }])
  })

  it('explains where it tried to connect, without the password', async () => {
    // Nothing listens on port 1.
    const failure = connectDatabase('postgresql://gbm:hunter2@127.0.0.1:1/gbm_core', logger)

    await expect(failure).rejects.toThrow(
      /No se pudo conectar a PostgreSQL en 127\.0\.0\.1:1\/gbm_core/
    )
    await expect(failure).rejects.not.toThrow(/hunter2/)
  })
})

import { pino } from 'pino'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'

import { createDatabase } from './client'
import { assertDatabaseReady } from './readiness'
import { runSeed } from './seed/run-seed'
import { truncateAll } from './truncate-all'

const logger = pino({ level: 'silent' })
const testDatabaseUrl = inject('testDatabaseUrl')
const database = createDatabase(testDatabaseUrl, logger)

beforeEach(async () => {
  await truncateAll(database.db)
})

afterAll(() => database.close())

describe('assertDatabaseReady', () => {
  it('asks for the seed when no admin exists', async () => {
    await expect(assertDatabaseReady(database.db)).rejects.toThrow(/npm run db:seed/)
  })

  it('passes once the database is seeded', async () => {
    await runSeed(database.db, {
      secret: 'test-secret-test-secret-test-secret',
      username: 'admin',
      password: 'initial-password',
      name: 'Administrador',
      resetAdminPassword: false,
      logger
    })

    await expect(assertDatabaseReady(database.db)).resolves.toBeUndefined()
  })

  it('asks for the migrations when the tables are missing', async () => {
    // The maintenance database never receives the application tables.
    const url = new URL(testDatabaseUrl)
    url.pathname = '/postgres'
    const unmigrated = createDatabase(url.href, logger)

    await expect(assertDatabaseReady(unmigrated.db)).rejects.toThrow(/npm run db:migrate/)
    await unmigrated.close()
  })
})

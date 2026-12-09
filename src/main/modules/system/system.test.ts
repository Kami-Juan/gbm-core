import { pino } from 'pino'
import { afterAll, describe, expect, inject, it } from 'vitest'

import { createDatabase } from '../../db/client'
import { createRouter } from '../../platform/router'
import { systemProcedures } from './system.procedures'

const logger = pino({ level: 'silent' })
const database = createDatabase(inject('testDatabaseUrl'), logger)
const router = createRouter(systemProcedures(database.db), { logger })

afterAll(() => database.close())

describe('system:health', () => {
  it('reports ok when the database answers', async () => {
    await expect(router.dispatch('system:health')).resolves.toEqual({
      ok: true,
      data: { ok: true }
    })
  })
})

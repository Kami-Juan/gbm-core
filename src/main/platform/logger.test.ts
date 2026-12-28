import { sql } from 'drizzle-orm'
import { pino } from 'pino'
import { afterAll, describe, expect, inject, it } from 'vitest'

import { createDatabase } from '../db/client'
import { captureLogger } from './capture-logger'
import { errorMessage } from './redaction'

const database = createDatabase(inject('testDatabaseUrl'), pino({ level: 'silent' }))

afterAll(() => database.close())

async function failedQuery(): Promise<unknown> {
  // Like any failed statement: drizzle puts the parameters in the message and the stack.
  return database.db
    .execute(sql`select ${'super-secret-password'}::int, ${'maria@gbm.com'}`)
    .catch((error: unknown) => error)
}

describe('createLogger', () => {
  it('redacts sensitive fields at any depth', () => {
    const { logger, output } = captureLogger()

    logger.info({
      password: 'a-password',
      body: { newPassword: 'b-password', currentPassword: 'c-password' },
      session: [{ token: 'a-session-token' }],
      req: { headers: { Authorization: 'Basic abc123', cookie: 'sid=a-cookie' } },
      user: { email: 'someone@example.com', username: 'maria' }
    })

    expect(output()).not.toMatch(/-password|a-session-token|abc123|a-cookie|someone@/)
    expect(output()).toContain('maria')
  })

  it('scrubs synthetic emails and bearer tokens from free text', () => {
    const { logger, output } = captureLogger()
    const child = logger.child({ note: 'for Maria.Lopez_1@gbm.com' })

    child.warn('request with Bearer abc.def-123 from juan@gbm.com')

    expect(output()).not.toMatch(/Lopez|abc\.def|juan@/)
    expect(output()).toContain('request with Bearer [redacted]')
  })

  it.each([
    ['under err', (error: unknown) => [{ err: error }, 'procedure failed'] as const],
    ['as the logged object', (error: unknown) => [error, 'procedure failed'] as const]
  ])('never logs the parameters of a failed query, %s', async (_name, args) => {
    const { logger, output } = captureLogger()
    const [first, message] = args(await failedQuery())

    logger.error(first, message)

    expect(output()).not.toMatch(/super-secret-password|maria@/)
    // Still says what failed.
    expect(output()).toContain('22P02')
    expect(output()).toContain('procedure failed')
  })

  it('keeps what PostgreSQL said when it repeats no value', async () => {
    const { logger, output } = captureLogger()
    const error = await database.db
      .execute(sql`select * from missing_table where id = ${'super-secret-password'}`)
      .catch((thrown: unknown) => thrown)

    logger.error({ err: error }, 'boom')

    expect(output()).toContain('relation \\"missing_table\\" does not exist')
    expect(output()).not.toContain('super-secret-password')
  })

  it('redacts the parameters of a failed query logged under any other name', async () => {
    const { logger, output } = captureLogger()

    logger.error({ error: await failedQuery() }, 'boom')

    expect(output()).not.toMatch(/super-secret-password|maria@/)
  })

  it('keeps the message and stack of an ordinary error', () => {
    const { logger, output } = captureLogger()

    logger.error({ err: new TypeError('cannot read the file') }, 'boom')

    expect(output()).toContain('cannot read the file')
    expect(output()).toContain('TypeError')
    expect(output()).toMatch(/\bat /)
  })
})

describe('errorMessage', () => {
  it('keeps what the app itself said about a failure', () => {
    const error = new Error('No se pudo conectar. Ejecuta npm run db:up.', {
      cause: new Error('connect ECONNREFUSED 127.0.0.1:5433')
    })

    expect(errorMessage(error)).toBe('No se pudo conectar. Ejecuta npm run db:up.')
  })

  it('never repeats the message of a failed query', async () => {
    const message = errorMessage(await failedQuery())

    expect(message).not.toMatch(/super-secret-password|maria@/)
    expect(message).toContain('22P02')
  })
})

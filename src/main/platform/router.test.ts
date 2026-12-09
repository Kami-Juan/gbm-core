import type { Err } from '@shared/contracts/common.contract'
import { pino } from 'pino'
import { beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { AppError } from './errors'
import { procedure, type RequestContext } from './procedure'
import { createRouter } from './router'

const logger = pino({ level: 'silent' })

const rename = procedure('things:rename')
  .input(z.strictObject({ id: z.string(), name: z.string().min(2) }))
  .handler(async ({ input }) => `${input.id}=${input.name}`)

const ping = procedure('things:ping').handler(async () => 'pong')

describe('router', () => {
  const router = createRouter([rename, ping], { logger })

  it('answers an unknown channel with a not_found envelope', async () => {
    await expect(router.dispatch('things:drop')).resolves.toMatchObject({
      ok: false,
      error: { code: 'not_found', reason: 'unknown_channel' }
    })
  })

  it('hands the parsed input to the handler', async () => {
    await expect(router.dispatch('things:rename', { id: '1', name: 'Casa' })).resolves.toEqual({
      ok: true,
      data: '1=Casa'
    })
  })

  it('reports each invalid field of a payload', async () => {
    const result = await router.dispatch('things:rename', { name: 'a', extra: true })

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'validation_error',
        details: {
          fields: {
            id: [expect.any(String)],
            name: [expect.any(String)],
            extra: [expect.any(String)]
          }
        }
      }
    })
  })

  it('rejects a payload that is not an object', async () => {
    await expect(router.dispatch('things:rename', 'Casa')).resolves.toMatchObject({
      ok: false,
      error: { code: 'validation_error', details: { fields: { _: [expect.any(String)] } } }
    })
  })

  it('rejects a payload sent to a procedure that takes none', async () => {
    await expect(router.dispatch('things:ping', { id: '1' })).resolves.toMatchObject({
      ok: false,
      error: { code: 'validation_error' }
    })
  })
})

describe('procedure pipeline', () => {
  const steps: string[] = []

  function signedIn(context: RequestContext) {
    steps.push('signedIn')

    return { ...context, userId: 'u1' }
  }

  function denied<TContext extends RequestContext>(_context: TContext): TContext {
    steps.push('denied')

    throw new AppError('forbidden', 'No tienes permiso.', { reason: 'missing_permission' })
  }

  const whoAmI = procedure('things:who-am-i')
    .use(signedIn)
    .handler(async ({ ctx }) => ctx.userId)

  const guarded = procedure('things:guarded')
    .input(z.strictObject({ id: z.string() }))
    .use(signedIn)
    .use(denied)
    .handler(async () => {
      steps.push('handler')
    })

  const broken = procedure('things:broken').handler(async () => {
    throw new Error('duplicate key value violates constraint "secret_table_pkey"')
  })

  const router = createRouter([whoAmI, guarded, broken], { logger })

  beforeEach(() => {
    steps.length = 0
  })

  it('gives the handler the context built by the guards', async () => {
    await expect(router.dispatch('things:who-am-i')).resolves.toEqual({ ok: true, data: 'u1' })
  })

  it('stops at the first guard that rejects and returns its error', async () => {
    await expect(router.dispatch('things:guarded', { id: '1' })).resolves.toEqual({
      ok: false,
      error: {
        code: 'forbidden',
        reason: 'missing_permission',
        message: 'No tienes permiso.',
        requestId: expect.any(String)
      }
    })
    expect(steps).toEqual(['signedIn', 'denied'])
  })

  it('validates the input before running any guard', async () => {
    await expect(router.dispatch('things:guarded', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'validation_error' }
    })
    expect(steps).toEqual([])
  })

  it('hides unexpected errors behind internal_error and logs them', async () => {
    const lines: string[] = []
    const capturing = pino({ level: 'error' }, { write: (line: string) => lines.push(line) })

    const result = await createRouter([broken], { logger: capturing }).dispatch('things:broken')

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'internal_error',
        message: expect.any(String),
        requestId: expect.any(String)
      }
    })
    expect(JSON.stringify(result)).not.toContain('secret_table')

    const { requestId } = (result as Err).error
    expect(lines.join('')).toContain(requestId)
    expect(lines.join('')).toContain('secret_table')
  })

  it('refuses two procedures on the same channel', () => {
    expect(() => createRouter([broken, broken], { logger })).toThrow(/things:broken/)
  })
})

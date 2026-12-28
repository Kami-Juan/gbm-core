import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { user } from '../../db/schema'
import type { Router } from '../../platform/router'
import { database, PASSWORD, seedDatabase, seededRoleId, signIn, startApp } from '../test-app'

const { db } = database

let admin: Router

beforeEach(async () => {
  await seedDatabase()
  admin = startApp()
  await signIn(admin, 'admin')
})

afterAll(() => database.close())

async function succeed<T = { id: string }>(channel: string, input?: unknown): Promise<T> {
  const result = await admin.dispatch(channel, input)

  if (!result.ok) {
    throw new Error(`${channel} failed: ${JSON.stringify(result.error)}`)
  }

  return result.data as T
}

const newClient = (changes: Record<string, unknown> = {}) => ({
  name: 'Constructora Norte',
  contactName: 'Ana Ruiz',
  contactEmail: 'ana@norte.mx',
  contactPhone: '999 123 4567',
  notes: 'Prefiere llamadas por la tarde.',
  ...changes
})

const timestamp = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)

describe('clients:create', () => {
  it('creates a Client that clients:get returns', async () => {
    const result = await admin.dispatch('clients:create', newClient())

    expect(result).toStrictEqual({
      ok: true,
      data: { id: expect.any(String), ...newClient(), createdAt: timestamp, updatedAt: timestamp }
    })
    const { id } = (result as { data: { id: string } }).data
    await expect(admin.dispatch('clients:get', { id })).resolves.toStrictEqual(result)
  })
})

// A signed-in User past the mandatory password change.
async function appWith(permissions: string[]): Promise<Router> {
  const { id } = await succeed('roles:create', { name: 'Tester', permissions })

  return appWithRole(id)
}

async function appWithRole(roleId: string): Promise<Router> {
  const { id } = await succeed('users:create', {
    username: 'maria',
    name: 'Maria Lopez',
    password: PASSWORD,
    roleId
  })
  await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, id))

  const app = startApp()
  await signIn(app, 'maria')

  return app
}

const forbidden = { ok: false, error: { code: 'forbidden', message: expect.any(String) } }

describe('client Permissions', () => {
  const attempts = (id: string) =>
    [
      ['clients:read', 'clients:list', {}],
      ['clients:read', 'clients:get', { id }],
      ['clients:create', 'clients:create', newClient({ name: 'Otro' })],
      ['clients:update', 'clients:update', { id, notes: 'Nueva nota' }],
      ['clients:delete', 'clients:delete', { id }]
    ] as const

  it.each(['clients:read', 'clients:create', 'clients:update', 'clients:delete'])(
    '%s allows only its own calls',
    async (granted) => {
      const { id } = await succeed('clients:create', newClient())
      const app = await appWith([granted])

      for (const [permission, channel, input] of attempts(id)) {
        await expect(app.dispatch(channel, input), channel).resolves.toMatchObject(
          permission === granted ? { ok: true } : forbidden
        )
      }
    }
  )

  it('lets the seeded User Role read but not write', async () => {
    const { id } = await succeed('clients:create', newClient())
    const app = await appWithRole(await seededRoleId('User'))

    for (const [permission, channel, input] of attempts(id)) {
      await expect(app.dispatch(channel, input), channel).resolves.toMatchObject(
        permission === 'clients:read' ? { ok: true } : forbidden
      )
    }
  })

  it('refuses every call without a session', async () => {
    const { id } = await succeed('clients:create', newClient())
    const stranger = startApp()

    for (const [, channel, input] of attempts(id)) {
      await expect(stranger.dispatch(channel, input), channel).resolves.toMatchObject({
        error: { code: 'unauthorized' }
      })
    }
  })
})

const invalidField = (field: string) => ({
  ok: false,
  error: { code: 'validation_error', details: { fields: { [field]: expect.any(Array) } } }
})

const duplicateName = { ok: false, error: { code: 'conflict', reason: 'duplicate_client_name' } }

describe('client fields', () => {
  it.each([undefined, null, '  '])(
    'leaves the optional ones empty when given %j',
    async (blank) => {
      await expect(
        admin.dispatch('clients:create', {
          name: 'Solo nombre',
          contactName: blank,
          contactEmail: blank,
          contactPhone: blank,
          notes: blank
        })
      ).resolves.toMatchObject({
        ok: true,
        data: { contactName: null, contactEmail: null, contactPhone: null, notes: null }
      })
    }
  )

  it.each([
    ['name', '  '],
    ['name', 'x'.repeat(121)],
    ['contactName', 'x'.repeat(121)],
    ['contactEmail', 'ana@'],
    ['contactPhone', '9'.repeat(31)],
    ['notes', 'x'.repeat(1001)],
    ['deletedAt', null]
  ])('rejects an invalid %s (%j)', async (field, value) => {
    await expect(
      admin.dispatch('clients:create', newClient({ [field]: value }))
    ).resolves.toMatchObject(invalidField(field))
  })

  it('refuses a name in use, whatever its case', async () => {
    await succeed('clients:create', newClient())

    await expect(
      admin.dispatch('clients:create', newClient({ name: ' CONSTRUCTORA NORTE ' }))
    ).resolves.toMatchObject(duplicateName)
  })

  it('answers two simultaneous requests for one name with one conflict', async () => {
    const results = await Promise.all([
      admin.dispatch('clients:create', newClient()),
      admin.dispatch('clients:create', newClient({ name: 'constructora norte' }))
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results.find((result) => !result.ok)).toMatchObject(duplicateName)
  })
})

type Detail = { updatedAt: string }

describe('clients:update', () => {
  it('changes only what it is given', async () => {
    const before = await succeed<Detail & { id: string }>('clients:create', newClient())

    const after = await succeed<Detail>('clients:update', {
      id: before.id,
      name: 'Constructora Sur',
      contactEmail: null
    })

    expect(after).toStrictEqual({
      ...before,
      name: 'Constructora Sur',
      contactEmail: null,
      updatedAt: expect.any(String)
    })
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt))
    await expect(succeed('clients:get', { id: before.id })).resolves.toStrictEqual(after)
  })

  it('lets a Client change the case of its own name', async () => {
    const { id } = await succeed('clients:create', newClient())

    await expect(
      admin.dispatch('clients:update', { id, name: 'CONSTRUCTORA NORTE' })
    ).resolves.toMatchObject({ ok: true, data: { name: 'CONSTRUCTORA NORTE' } })
  })

  it("refuses another Client's name, changing nothing", async () => {
    await succeed('clients:create', newClient())
    const { id } = await succeed('clients:create', newClient({ name: 'Otro' }))

    await expect(
      admin.dispatch('clients:update', { id, name: 'constructora norte', notes: 'x' })
    ).resolves.toMatchObject(duplicateName)
    await expect(succeed('clients:get', { id })).resolves.toMatchObject({
      name: 'Otro',
      notes: newClient().notes
    })
  })

  it.each([
    ['_', {}],
    ['name', { name: null }],
    ['contactEmail', { contactEmail: 'ana@' }]
  ])('rejects an invalid %s', async (field, changes) => {
    const { id } = await succeed('clients:create', newClient())

    await expect(admin.dispatch('clients:update', { id, ...changes })).resolves.toMatchObject(
      invalidField(field)
    )
  })
})

describe('clients:delete', () => {
  it('archives a Client, which then cannot be opened, edited or archived', async () => {
    const { id } = await succeed('clients:create', newClient())

    await expect(admin.dispatch('clients:delete', { id })).resolves.toStrictEqual({
      ok: true,
      data: undefined
    })

    for (const [channel, input] of [
      ['clients:get', { id }],
      ['clients:update', { id, notes: 'x' }],
      ['clients:delete', { id }]
    ] as const) {
      await expect(admin.dispatch(channel, input), channel).resolves.toMatchObject({
        ok: false,
        error: { code: 'not_found' }
      })
    }
  })

  it('frees the name', async () => {
    const { id } = await succeed('clients:create', newClient())
    await succeed('clients:delete', { id })

    await expect(admin.dispatch('clients:create', newClient())).resolves.toMatchObject({
      ok: true
    })
  })
})

type Page = { items: { name: string }[]; total: number }

const names = async (input: Record<string, unknown> = {}) =>
  (await succeed<Page>('clients:list', input)).items.map((item) => item.name)

describe('clients:list', () => {
  // Creation order differs from name and contact order.
  beforeEach(async () => {
    const create = (name: string, changes: Record<string, unknown>) =>
      succeed('clients:create', { name, ...changes })

    await create('Delta', { contactName: 'Bruno', contactEmail: 'obras@delta.mx' })
    await create('alfa', { contactName: 'Carla', contactPhone: '100% 555' })
    await create('Charlie', { contactName: 'Ana', notes: 'secreto' })
  })

  it('lists summaries by name, 20 per page', async () => {
    const page = await succeed<Page>('clients:list', {})

    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 3, totalPages: 1 })
    expect(page.items.map((item) => item.name)).toEqual(['alfa', 'Charlie', 'Delta'])
    expect(page.items[2]).toStrictEqual({
      id: expect.any(String),
      name: 'Delta',
      contactName: 'Bruno',
      contactEmail: 'obras@delta.mx',
      contactPhone: null,
      createdAt: timestamp,
      updatedAt: timestamp
    })
  })

  it.each([
    ['name', 'desc', ['Delta', 'Charlie', 'alfa']],
    ['contactName', 'asc', ['Charlie', 'Delta', 'alfa']],
    ['contactName', 'desc', ['alfa', 'Delta', 'Charlie']],
    ['createdAt', 'asc', ['Delta', 'alfa', 'Charlie']],
    ['createdAt', 'desc', ['Charlie', 'alfa', 'Delta']]
  ])('sorts by %s %s', async (sortBy, sortDirection, expected) => {
    await expect(names({ sortBy, sortDirection })).resolves.toEqual(expected)
  })

  it('sorts names as a person would, whatever their case or accents', async () => {
    await succeed('clients:create', { name: 'Ángel' })

    await expect(names()).resolves.toEqual(['alfa', 'Ángel', 'Charlie', 'Delta'])
  })

  it('paginates', async () => {
    await expect(succeed('clients:list', { page: 2, pageSize: 2 })).resolves.toMatchObject({
      items: [{ name: 'Delta' }],
      page: 2,
      total: 3,
      totalPages: 2
    })
  })

  it.each([
    ['HARL', ['Charlie']],
    ['carla', ['alfa']],
    ['obras@', ['Delta']],
    // `%` is text, not a wildcard.
    ['%', ['alfa']],
    // Notes are not searched.
    ['secreto', []]
  ])('searches name and contact for %s', async (search, expected) => {
    await expect(names({ search })).resolves.toEqual(expected)
  })

  it('leaves archived Clients out, of the items and the total', async () => {
    const page = await succeed<{ items: { id: string }[] }>('clients:list', { search: 'alfa' })
    await succeed('clients:delete', { id: page.items[0]!.id })

    await expect(succeed('clients:list', {})).resolves.toMatchObject({
      items: [{ name: 'Charlie' }, { name: 'Delta' }],
      total: 2
    })
    await expect(names({ search: 'alfa' })).resolves.toEqual([])
  })

  it.each([
    ['sortBy', 'notes'],
    ['pageSize', 101],
    ['deletedAt', null]
  ])('rejects an invalid %s', async (field, value) => {
    await expect(admin.dispatch('clients:list', { [field]: value })).resolves.toMatchObject(
      invalidField(field)
    )
  })
})

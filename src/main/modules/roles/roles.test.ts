import { eq, sql } from 'drizzle-orm'
import { pino } from 'pino'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'

import { createAuth } from '../../auth/auth'
import { createDatabase, type DbClient } from '../../db/client'
import { role, user } from '../../db/schema'
import { runSeed } from '../../db/seed/run-seed'
import { truncateAll } from '../../db/truncate-all'
import { createRouter, type Router } from '../../platform/router'
import type { SessionStore } from '../../platform/session-store'
import { createProcedures } from '..'

const logger = pino({ level: 'silent' })
const database = createDatabase(inject('testDatabaseUrl'), logger)
const { db } = database

const SECRET = 'test-secret-test-secret-test-secret'
const PASSWORD = 'initial-password'

// One signed-in "desktop": its own token, the shared database.
function startApp(): Router {
  let token: string | null = null
  const sessionStore: SessionStore = {
    read: async () => token,
    write: async (next) => {
      token = next
    },
    clear: async () => {
      token = null
    }
  }
  const authFor = (client: DbClient) => createAuth(client, SECRET, logger)

  return createRouter(createProcedures({ db, authFor, sessionStore }), { logger })
}

let admin: Router
let userRoleId: string
let adminRoleId: string

async function roleId(name: string): Promise<string> {
  const [found] = await db.select({ id: role.id }).from(role).where(eq(role.name, name))

  if (!found) {
    throw new Error(`Missing seeded role ${name}`)
  }

  return found.id
}

beforeEach(async () => {
  await truncateAll(db)
  await runSeed(db, {
    secret: SECRET,
    username: 'admin',
    password: PASSWORD,
    name: 'Administrador',
    resetAdminPassword: false,
    logger
  })
  userRoleId = await roleId('User')
  adminRoleId = await roleId('Admin')
  admin = startApp()
  await signIn(admin, 'admin')
})

afterAll(() => database.close())

const signIn = (app: Router, username: string) =>
  app.dispatch('auth:sign-in', { username, password: PASSWORD })

async function succeed<T = { id: string }>(channel: string, input?: unknown): Promise<T> {
  const result = await admin.dispatch(channel, input)

  if (!result.ok) {
    throw new Error(`${channel} failed: ${JSON.stringify(result.error)}`)
  }

  return result.data as T
}

const newRole = (changes: Record<string, unknown> = {}) => ({
  name: 'Architect',
  description: 'Designs the projects.',
  permissions: ['projects:read', 'clients:read'],
  ...changes
})

const createRole = async (changes: Record<string, unknown> = {}) =>
  (await succeed('roles:create', newRole(changes))).id

// A User of that Role who is past the mandatory password change.
async function createMember(roleId: string, username = 'maria'): Promise<string> {
  const { id } = await succeed('users:create', {
    username,
    name: 'Maria Lopez',
    password: PASSWORD,
    roleId
  })
  await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, id))

  return id
}

const timestamp = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)

const conflict = (reason: string) => ({ ok: false, error: { code: 'conflict', reason } })

const invalidField = (field: string) => ({
  ok: false,
  error: { code: 'validation_error', details: { fields: { [field]: expect.any(Array) } } }
})

describe('roles:create', () => {
  it('creates a Role with some Permissions, listed in catalog order', async () => {
    const result = await admin.dispatch('roles:create', newRole())

    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        name: 'Architect',
        description: 'Designs the projects.',
        isSystem: false,
        permissionCount: 2,
        userCount: 0,
        permissions: ['clients:read', 'projects:read'],
        createdAt: timestamp,
        updatedAt: timestamp
      }
    })
    const { id } = (result as { data: { id: string } }).data
    await expect(admin.dispatch('roles:get', { id })).resolves.toStrictEqual(result)
  })

  it.each([undefined, null, '  '])('has no description when given %j', async (description) => {
    await expect(
      admin.dispatch('roles:create', newRole({ description, permissions: [] }))
    ).resolves.toMatchObject({ ok: true, data: { description: null, permissions: [] } })
  })

  it.each([
    ['name', ' A '],
    ['name', 'x'.repeat(41)],
    ['description', 'x'.repeat(201)],
    ['permissions.0', ['users:create']],
    ['permissions', ['clients:read', 'clients:read']],
    ['isSystem', true]
  ])('rejects an invalid %s (%j)', async (field, value) => {
    const key = field.split('.')[0]!

    await expect(admin.dispatch('roles:create', newRole({ [key]: value }))).resolves.toMatchObject(
      invalidField(field)
    )
  })

  it('refuses a name in use, whatever its case', async () => {
    await createRole()

    await expect(
      admin.dispatch('roles:create', newRole({ name: ' ARCHITECT ' }))
    ).resolves.toMatchObject(conflict('duplicate_role_name'))
  })

  it.each(['Admin', 'ADMIN'])('reserves the name %s', async (name) => {
    await expect(admin.dispatch('roles:create', newRole({ name }))).resolves.toMatchObject(
      conflict('role_name_reserved')
    )
  })

  it('answers two simultaneous requests for one name with one conflict', async () => {
    const results = await Promise.all([
      admin.dispatch('roles:create', newRole()),
      admin.dispatch('roles:create', newRole({ name: 'architect' }))
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results.find((result) => !result.ok)).toMatchObject(conflict('duplicate_role_name'))
  })
})

describe('the Admin Role', () => {
  it('reports the whole catalog', async () => {
    await expect(admin.dispatch('roles:get', { id: adminRoleId })).resolves.toMatchObject({
      ok: true,
      data: {
        name: 'Admin',
        isSystem: true,
        userCount: 1,
        permissionCount: 8,
        permissions: [
          'clients:read',
          'clients:create',
          'clients:update',
          'clients:delete',
          'projects:read',
          'projects:create',
          'projects:update',
          'projects:delete'
        ]
      }
    })
  })

  it.each([
    ['roles:update', { name: 'Boss' }],
    ['roles:update', { permissions: [] }],
    ['roles:delete', {}]
  ])('refuses %s %j', async (channel, input) => {
    const before = await succeed('roles:get', { id: adminRoleId })

    await expect(admin.dispatch(channel, { id: adminRoleId, ...input })).resolves.toMatchObject({
      ok: false,
      error: { code: 'forbidden', reason: 'system_role_protected' }
    })
    await expect(succeed('roles:get', { id: adminRoleId })).resolves.toStrictEqual(before)
  })
})

type Detail = { name: string; description: string | null; permissions: string[]; updatedAt: string }

describe('roles:update', () => {
  it('renames, describes and re-permissions a Role', async () => {
    const id = await createRole()

    await expect(
      admin.dispatch('roles:update', {
        id,
        name: 'Draftsman',
        description: null,
        permissions: ['clients:create']
      })
    ).resolves.toMatchObject({
      ok: true,
      data: { name: 'Draftsman', description: null, permissions: ['clients:create'] }
    })
  })

  it('changes only what it is given', async () => {
    const id = await createRole()
    const before = await succeed<Detail>('roles:get', { id })

    const after = await succeed<Detail>('roles:update', { id, permissions: [] })

    expect(after).toStrictEqual({
      ...before,
      permissions: [],
      permissionCount: 0,
      updatedAt: expect.any(String)
    })
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt))
  })

  it('edits the seeded User Role', async () => {
    await expect(
      admin.dispatch('roles:update', { id: userRoleId, permissions: ['clients:read'] })
    ).resolves.toMatchObject({ ok: true, data: { permissions: ['clients:read'] } })
  })

  it('lets a Role change the case of its own name', async () => {
    const id = await createRole()

    await expect(admin.dispatch('roles:update', { id, name: 'ARCHITECT' })).resolves.toMatchObject({
      ok: true,
      data: { name: 'ARCHITECT' }
    })
  })

  it.each([
    ['user', conflict('duplicate_role_name')],
    ['admin', conflict('role_name_reserved')]
  ])('refuses the name %s, changing nothing', async (name, refusal) => {
    const id = await createRole()

    await expect(
      admin.dispatch('roles:update', { id, name, permissions: [] })
    ).resolves.toMatchObject(refusal)
    await expect(succeed('roles:get', { id })).resolves.toMatchObject({
      name: 'Architect',
      permissionCount: 2
    })
  })

  it.each([
    ['_', {}],
    ['permissions.0', { permissions: ['clients:destroy'] }],
    ['name', { name: null }]
  ])('rejects an invalid %s', async (field, changes) => {
    const id = await createRole()

    await expect(admin.dispatch('roles:update', { id, ...changes })).resolves.toMatchObject(
      invalidField(field)
    )
  })

  it('applies to the assigned User on their next call', async () => {
    const id = await createRole()
    await createMember(id)
    const theirs = startApp()
    await signIn(theirs, 'maria')
    await expect(theirs.dispatch('auth:get-session')).resolves.toMatchObject({
      data: { permissions: ['clients:read', 'projects:read'] }
    })

    await succeed('roles:update', { id, permissions: ['projects:delete'] })

    await expect(theirs.dispatch('auth:get-session')).resolves.toMatchObject({
      data: { permissions: ['projects:delete'] }
    })
  })
})

// Holds every write of one kind to `table` for a second, while `work` runs.
async function duringSlow(event: 'insert' | 'delete', table: string, work: () => Promise<void>) {
  await db.execute(
    sql.raw(`create function slow_write() returns trigger language plpgsql
      as $$ begin perform pg_sleep(1); return coalesce(new, old); end $$`)
  )
  await db.execute(
    sql.raw(`create trigger slow_write before ${event} on "${table}"
      for each row execute function slow_write()`)
  )

  try {
    await work()
  } finally {
    await db.execute(sql`drop function slow_write() cascade`)
  }
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 500))

describe('roles:delete', () => {
  it('removes a Role nobody has, with its Permissions', async () => {
    const id = await createRole()

    await expect(admin.dispatch('roles:delete', { id })).resolves.toStrictEqual({
      ok: true,
      data: undefined
    })

    await expect(admin.dispatch('roles:get', { id })).resolves.toMatchObject({
      error: { code: 'not_found' }
    })
    // The name is free again.
    await expect(admin.dispatch('roles:create', newRole())).resolves.toMatchObject({ ok: true })
  })

  it('refuses a Role in use, saying by how many Users', async () => {
    const id = await createRole()
    const member = await createMember(id)
    await createMember(id, 'bruno')
    // An inactive User still has the Role.
    await succeed('users:deactivate', { id: member })

    await expect(admin.dispatch('roles:delete', { id })).resolves.toMatchObject({
      ok: false,
      error: { code: 'conflict', reason: 'role_in_use', details: { userCount: 2 } }
    })
    await expect(succeed('roles:get', { id })).resolves.toMatchObject({
      userCount: 2,
      permissionCount: 2
    })
  })

  it('answers that it is in use when a User is being given it', async () => {
    const id = await createRole()

    await duringSlow('insert', 'user', async () => {
      const creating = createMember(id)
      await pause()

      await expect(admin.dispatch('roles:delete', { id })).resolves.toMatchObject(
        conflict('role_in_use')
      )
      await creating
    })
  })

  it('does not let a User be given a Role while it is being deleted', async () => {
    const id = await createRole()

    await duringSlow('delete', 'role', async () => {
      const deleting = admin.dispatch('roles:delete', { id })
      await pause()

      await expect(
        admin.dispatch('users:create', {
          username: 'maria',
          name: 'Maria Lopez',
          password: PASSWORD,
          roleId: id
        })
      ).resolves.toMatchObject(invalidField('roleId'))
      await expect(deleting).resolves.toMatchObject({ ok: true })
    })
  })
})

describe('an unknown Role', () => {
  it.each([
    ['roles:get', {}],
    ['roles:update', { name: 'Other' }],
    ['roles:delete', {}]
  ])('is not found by %s', async (channel, input) => {
    await expect(admin.dispatch(channel, { id: 'no-such-role', ...input })).resolves.toMatchObject({
      ok: false,
      error: { code: 'not_found' }
    })
  })
})

type Page = { items: { name: string }[]; total: number }

const names = async (input: Record<string, unknown> = {}) =>
  (await succeed<Page>('roles:list', input)).items.map((item) => item.name)

describe('roles:list', () => {
  // Created in this order, after the seeded Roles, so creation order differs from name order.
  beforeEach(async () => {
    await createRole({ name: 'Zeta', description: 'Reviews 100% of plans' })
    await createRole({ name: 'Draftsman', description: null, permissions: [] })
  })

  it('lists summaries by name, 20 per page', async () => {
    const page = await succeed<Page>('roles:list', {})

    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 4, totalPages: 1 })
    expect(page.items.map((item) => item.name)).toEqual(['Admin', 'Draftsman', 'User', 'Zeta'])
    expect(page.items[0]).toStrictEqual({
      id: adminRoleId,
      name: 'Admin',
      description: 'Rol de sistema con acceso total.',
      isSystem: true,
      permissionCount: 8,
      userCount: 1,
      createdAt: timestamp
    })
    expect(page.items[3]).toMatchObject({ permissionCount: 2, userCount: 0 })
  })

  it.each([
    ['name', 'desc', ['Zeta', 'User', 'Draftsman', 'Admin']],
    ['createdAt', 'asc', ['Admin', 'User', 'Zeta', 'Draftsman']],
    ['createdAt', 'desc', ['Draftsman', 'Zeta', 'User', 'Admin']]
  ])('sorts by %s %s', async (sortBy, sortDirection, expected) => {
    await expect(names({ sortBy, sortDirection })).resolves.toEqual(expected)
  })

  it('paginates', async () => {
    await expect(succeed('roles:list', { page: 2, pageSize: 3 })).resolves.toMatchObject({
      items: [{ name: 'Zeta' }],
      page: 2,
      total: 4,
      totalPages: 2
    })
    await expect(succeed('roles:list', { page: 3, pageSize: 3 })).resolves.toMatchObject({
      items: [],
      total: 4
    })
  })

  it.each([
    ['draft', ['Draftsman']],
    ['CONSULTA', ['User']],
    // `%` is text, not a wildcard.
    ['%', ['Zeta']],
    ['nothing', []]
  ])('searches name and description for %s', async (search, expected) => {
    await expect(names({ search })).resolves.toEqual(expected)
  })

  it.each([
    ['sortBy', 'description'],
    ['pageSize', 101],
    ['isSystem', true]
  ])('rejects an invalid %s', async (field, value) => {
    await expect(admin.dispatch('roles:list', { [field]: value })).resolves.toMatchObject(
      invalidField(field)
    )
  })
})

describe('guards', () => {
  it.each([
    ['roles:list', {}],
    ['roles:get', {}],
    ['roles:create', newRole({ name: 'Intruder' })],
    ['roles:update', { name: 'Intruder' }],
    ['roles:delete', {}]
  ])('keeps %s to the Seeded Admin', async (channel, input) => {
    const id = await createRole()
    await createMember(userRoleId)
    // These take the id of the Role they act on.
    const payload = ['roles:get', 'roles:update', 'roles:delete'].includes(channel)
      ? { id, ...input }
      : input
    const stranger = startApp()

    await expect(stranger.dispatch(channel, payload)).resolves.toMatchObject({
      error: { code: 'unauthorized' }
    })

    await signIn(stranger, 'maria')
    await expect(stranger.dispatch(channel, payload)).resolves.toMatchObject({
      error: { code: 'forbidden' }
    })
  })
})

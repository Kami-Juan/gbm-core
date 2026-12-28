import { eq, sql } from 'drizzle-orm'
import { pino } from 'pino'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'

import { createAuth } from '../../auth/auth'
import { createDatabase, type DbClient } from '../../db/client'
import { role, session, user } from '../../db/schema'
import { runSeed } from '../../db/seed/run-seed'
import { truncateAll } from '../../db/truncate-all'
import { createId } from '../../platform/ids'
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

  return createRouter(createProcedures({ db, authFor, sessionStore }), {
    logger
  })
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

const signIn = (app: Router, username: string, password = PASSWORD) =>
  app.dispatch('auth:sign-in', { username, password })

const newUser = (changes: Record<string, unknown> = {}) => ({
  username: 'maria',
  name: 'Maria Lopez',
  password: PASSWORD,
  roleId: userRoleId,
  ...changes
})

async function createUser(changes: Record<string, unknown> = {}): Promise<string> {
  const result = await admin.dispatch('users:create', newUser(changes))

  if (!result.ok) {
    throw new Error(`users:create failed: ${JSON.stringify(result.error)}`)
  }

  return (result.data as { id: string }).id
}

describe('users:create', () => {
  it('creates a User who can sign in and must change the password', async () => {
    const result = await admin.dispatch('users:create', newUser({ username: 'Maria' }))

    const timestamp = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)
    expect(result).toStrictEqual({
      ok: true,
      data: {
        id: expect.any(String),
        username: 'maria',
        name: 'Maria Lopez',
        role: { id: userRoleId, name: 'User', isSystem: false },
        roleId: userRoleId,
        isActive: true,
        mustChangePassword: true,
        createdAt: timestamp,
        updatedAt: timestamp
      }
    })
    const theirs = startApp()
    await expect(signIn(theirs, 'maria')).resolves.toMatchObject({
      ok: true,
      data: { username: 'maria', isAdmin: false, mustChangePassword: true }
    })
  })

  it('returns the same User through users:get', async () => {
    const created = await admin.dispatch('users:create', newUser())
    const { id } = (created as { data: { id: string } }).data

    await expect(admin.dispatch('users:get', { id })).resolves.toStrictEqual(created)
  })
})

const conflict = (reason: string) => ({ ok: false, error: { code: 'conflict', reason } })

const invalidField = (field: string) => ({
  ok: false,
  error: { code: 'validation_error', details: { fields: { [field]: expect.any(Array) } } }
})

describe('users:create refusals', () => {
  it('refuses a username in use, whatever its case', async () => {
    await createUser()

    await expect(
      admin.dispatch('users:create', newUser({ username: 'MARIA' }))
    ).resolves.toMatchObject(conflict('duplicate_username'))
  })

  it.each(['admin', 'root', 'System', 'seed', 'support'])(
    'refuses the reserved username %s',
    async (username) => {
      await expect(admin.dispatch('users:create', newUser({ username }))).resolves.toMatchObject(
        conflict('username_reserved')
      )
    }
  )

  it('refuses a username somebody used before', async () => {
    const id = await createUser()
    await admin.dispatch('users:update', { id, username: 'maria.lopez' })

    await expect(admin.dispatch('users:create', newUser())).resolves.toMatchObject(
      conflict('username_reserved')
    )
  })

  it('answers two simultaneous requests for one username with one conflict', async () => {
    const results = await Promise.all([
      admin.dispatch('users:create', newUser()),
      admin.dispatch('users:create', newUser())
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results.find((result) => !result.ok)).toMatchObject(conflict('duplicate_username'))
  })

  it.each([
    ['username', 'ab'],
    ['username', 'x'.repeat(31)],
    ['username', 'maría lópez'],
    ['name', ' M '],
    ['name', 'x'.repeat(81)],
    ['password', 'short'],
    ['password', 'x'.repeat(129)],
    ['email', 'maria@example.com']
  ])('rejects an invalid %s (%s)', async (field, value) => {
    await expect(
      admin.dispatch('users:create', newUser({ [field]: value }))
    ).resolves.toMatchObject(invalidField(field))
  })

  it.each([
    ['the system Role', () => adminRoleId],
    ['an unknown Role', () => 'no-such-role']
  ])('does not assign %s', async (_case, id) => {
    await expect(admin.dispatch('users:create', newUser({ roleId: id() }))).resolves.toMatchObject(
      invalidField('roleId')
    )

    // Nothing was left behind, so the username is still free.
    await expect(admin.dispatch('users:create', newUser())).resolves.toMatchObject({ ok: true })
  })
})

type Page = {
  items: { username: string }[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

async function list(input: Record<string, unknown> = {}): Promise<Page> {
  const result = await admin.dispatch('users:list', input)

  if (!result.ok) {
    throw new Error(`users:list failed: ${JSON.stringify(result.error)}`)
  }

  return result.data as Page
}

const usernames = async (input: Record<string, unknown> = {}) =>
  (await list(input)).items.map((item) => item.username)

describe('users:list', () => {
  let managerRoleId: string

  // Created in this order, so creation order differs from both name and username order.
  beforeEach(async () => {
    managerRoleId = createId()
    await db.insert(role).values({ id: managerRoleId, name: 'Manager' })
    await createUser({ username: 'zoe', name: 'Beatriz Ruiz' })
    await createUser({ username: 'bruno', name: 'Carlos Diaz', roleId: managerRoleId })
    await createUser({ username: 'mia_x', name: 'Zulema 100%' })
  })

  it('lists summaries by name, 20 per page', async () => {
    const page = await list()

    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 4, totalPages: 1 })
    expect(page.items.map((item) => item.username)).toEqual(['admin', 'zoe', 'bruno', 'mia_x'])
    expect(page.items[1]).toStrictEqual({
      id: expect.any(String),
      username: 'zoe',
      name: 'Beatriz Ruiz',
      role: { id: userRoleId, name: 'User', isSystem: false },
      isActive: true,
      createdAt: expect.any(String)
    })
  })

  it.each([
    ['name', 'desc', ['mia_x', 'bruno', 'zoe', 'admin']],
    ['username', 'asc', ['admin', 'bruno', 'mia_x', 'zoe']],
    ['createdAt', 'asc', ['admin', 'zoe', 'bruno', 'mia_x']],
    ['createdAt', 'desc', ['mia_x', 'bruno', 'zoe', 'admin']]
  ])('sorts by %s %s', async (sortBy, sortDirection, expected) => {
    await expect(usernames({ sortBy, sortDirection })).resolves.toEqual(expected)
  })

  it('breaks ties by id, in the same direction', async () => {
    await db.update(user).set({ name: 'Same Name' })

    await expect(usernames()).resolves.toEqual(['admin', 'zoe', 'bruno', 'mia_x'])
    await expect(usernames({ sortDirection: 'desc' })).resolves.toEqual([
      'mia_x',
      'bruno',
      'zoe',
      'admin'
    ])
  })

  it('paginates', async () => {
    const second = await list({ page: 2, pageSize: 3 })

    expect(second).toMatchObject({ page: 2, pageSize: 3, total: 4, totalPages: 2 })
    expect(second.items.map((item) => item.username)).toEqual(['mia_x'])
    await expect(list({ page: 3, pageSize: 3 })).resolves.toMatchObject({ items: [], total: 4 })
  })

  it.each([
    ['BEATRIZ', ['zoe']],
    ['run', ['bruno']],
    // `%` and `_` are text, not wildcards.
    ['%', ['mia_x']],
    ['_', ['mia_x']],
    ['\\', []],
    ['gbm.com', []]
  ])('searches name and username for %s', async (search, expected) => {
    await expect(usernames({ search })).resolves.toEqual(expected)
  })

  it('filters by active state and Role', async () => {
    await db.update(user).set({ banned: true }).where(eq(user.username, 'zoe'))

    await expect(usernames({ isActive: false })).resolves.toEqual(['zoe'])
    await expect(usernames({ isActive: true })).resolves.toEqual(['admin', 'bruno', 'mia_x'])
    await expect(usernames({ roleId: managerRoleId })).resolves.toEqual(['bruno'])
    await expect(list({ roleId: userRoleId, isActive: true })).resolves.toMatchObject({
      total: 1
    })
  })

  it.each([
    ['sortBy', 'email'],
    ['sortDirection', 'up'],
    ['page', 0],
    ['pageSize', 101],
    ['search', 'x'.repeat(101)],
    ['isActive', 'yes']
  ])('rejects an invalid %s', async (field, value) => {
    await expect(admin.dispatch('users:list', { [field]: value })).resolves.toMatchObject(
      invalidField(field)
    )
  })
})

describe('users:update', () => {
  it('edits username, display name and Role', async () => {
    const managerRoleId = createId()
    await db.insert(role).values({ id: managerRoleId, name: 'Manager' })
    const id = await createUser()

    await expect(
      admin.dispatch('users:update', {
        id,
        username: 'Maria.Lopez',
        name: 'Maria L. Lopez',
        roleId: managerRoleId
      })
    ).resolves.toMatchObject({
      ok: true,
      data: {
        id,
        username: 'maria.lopez',
        name: 'Maria L. Lopez',
        roleId: managerRoleId,
        role: { name: 'Manager' },
        mustChangePassword: true
      }
    })
    await expect(signIn(startApp(), 'maria.lopez')).resolves.toMatchObject({ ok: true })
    await expect(signIn(startApp(), 'maria')).resolves.toMatchObject({ ok: false })
  })

  it('accepts the current values sent back, changing one field only', async () => {
    const id = await createUser()

    await expect(
      admin.dispatch('users:update', {
        id,
        username: 'maria',
        name: 'Maria Ruiz',
        roleId: userRoleId
      })
    ).resolves.toMatchObject({ ok: true, data: { username: 'maria', name: 'Maria Ruiz' } })
  })

  it('records every username the User has had, so none comes back', async () => {
    const id = await createUser()
    await admin.dispatch('users:update', { id, username: 'second' })
    await admin.dispatch('users:update', { id, username: 'third' })

    for (const username of ['maria', 'second']) {
      await expect(admin.dispatch('users:update', { id, username })).resolves.toMatchObject(
        conflict('username_reserved')
      )
      await expect(admin.dispatch('users:create', newUser({ username }))).resolves.toMatchObject(
        conflict('username_reserved')
      )
    }
  })

  it.each([
    ['another User', 'bruno', 'duplicate_username'],
    ['the Seeded Admin', 'admin', 'username_reserved'],
    ['a reserved word', 'root', 'username_reserved']
  ])('refuses the username of %s', async (_case, username, reason) => {
    await createUser({ username: 'bruno' })
    const id = await createUser()

    await expect(admin.dispatch('users:update', { id, username })).resolves.toMatchObject(
      conflict(reason)
    )
    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({
      data: { username: 'maria' }
    })
  })

  it('does not assign the system Role', async () => {
    const id = await createUser()

    await expect(
      admin.dispatch('users:update', { id, roleId: adminRoleId })
    ).resolves.toMatchObject(invalidField('roleId'))
  })

  it('requires something to change', async () => {
    const id = await createUser()

    await expect(admin.dispatch('users:update', { id })).resolves.toMatchObject(invalidField('_'))
  })
})

describe('the Seeded Admin', () => {
  const protectedAdmin = {
    ok: false,
    error: { code: 'forbidden', reason: 'seeded_admin_protected' }
  }

  async function adminId(): Promise<string> {
    const [found] = await db.select().from(user).where(eq(user.username, 'admin'))

    return found?.id ?? ''
  }

  it('keeps its Role', async () => {
    const id = await adminId()

    await expect(
      admin.dispatch('users:update', { id, roleId: userRoleId, name: 'Otro' })
    ).resolves.toMatchObject(protectedAdmin)
    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({
      data: { name: 'Administrador', roleId: adminRoleId }
    })
  })

  it('can change its own name, sending its Role back', async () => {
    await expect(
      admin.dispatch('users:update', { id: await adminId(), name: 'Juan', roleId: adminRoleId })
    ).resolves.toMatchObject({ ok: true, data: { name: 'Juan', username: 'admin' } })
  })

  it('cannot be deactivated', async () => {
    await expect(
      admin.dispatch('users:deactivate', { id: await adminId() })
    ).resolves.toMatchObject(protectedAdmin)
    await expect(signIn(startApp(), 'admin')).resolves.toMatchObject({ ok: true })
  })

  it('cannot reset its own password here', async () => {
    await expect(
      admin.dispatch('users:reset-password', {
        id: await adminId(),
        newPassword: 'a-brand-new-password'
      })
    ).resolves.toMatchObject(protectedAdmin)
    await expect(signIn(startApp(), 'admin')).resolves.toMatchObject({
      ok: true,
      data: { mustChangePassword: false }
    })
  })
})

const unauthorized = { ok: false, error: { code: 'unauthorized' } }

async function signedIn(username: string): Promise<Router> {
  const app = startApp()
  await signIn(app, username)

  return app
}

describe('users:reset-password', () => {
  const newPassword = 'a-brand-new-password'

  it('sets the password, signs the User out and forces a change', async () => {
    const id = await createUser()
    await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, id))
    const theirs = await signedIn('maria')

    await expect(
      admin.dispatch('users:reset-password', { id, newPassword })
    ).resolves.toStrictEqual({ ok: true, data: undefined })

    expect(await db.select().from(session).where(eq(session.userId, id))).toEqual([])
    await expect(theirs.dispatch('auth:get-session')).resolves.toEqual({ ok: true, data: null })
    await expect(signIn(startApp(), 'maria')).resolves.toMatchObject(unauthorized)
    await expect(signIn(startApp(), 'maria', newPassword)).resolves.toMatchObject({
      ok: true,
      data: { mustChangePassword: true }
    })
    // The admin's own session is untouched.
    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({ ok: true })
  })

  it('rejects a short password', async () => {
    const id = await createUser()

    await expect(
      admin.dispatch('users:reset-password', { id, newPassword: 'short' })
    ).resolves.toMatchObject(invalidField('newPassword'))
  })
})

describe('users:deactivate and users:reactivate', () => {
  it('revokes sessions and blocks sign-in until reactivated', async () => {
    const id = await createUser()
    const theirs = await signedIn('maria')

    await expect(admin.dispatch('users:deactivate', { id })).resolves.toStrictEqual({
      ok: true,
      data: undefined
    })

    expect(await db.select().from(session).where(eq(session.userId, id))).toEqual([])
    await expect(theirs.dispatch('auth:get-session')).resolves.toEqual({ ok: true, data: null })
    await expect(signIn(startApp(), 'maria')).resolves.toMatchObject(unauthorized)
    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({
      data: { isActive: false }
    })

    await expect(admin.dispatch('users:reactivate', { id })).resolves.toStrictEqual({
      ok: true,
      data: undefined
    })
    await expect(signIn(startApp(), 'maria')).resolves.toMatchObject({ ok: true })
    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({
      data: { isActive: true }
    })
  })
})

// Makes PostgreSQL misbehave on every write of one kind to `session`, while `work` runs.
async function duringSession(event: 'insert' | 'delete', body: string, work: () => Promise<void>) {
  await db.execute(
    sql.raw(`create function session_fault() returns trigger language plpgsql
      as $$ begin ${body}; return coalesce(new, old); end $$`)
  )
  await db.execute(
    sql.raw(`create trigger session_fault before ${event} on session
      for each row execute function session_fault()`)
  )

  try {
    await work()
  } finally {
    await db.execute(sql`drop function session_fault() cascade`)
  }
}

describe('a deactivation that cannot finish', () => {
  it('leaves the User active, with the session still working', async () => {
    const id = await createUser()
    const theirs = await signedIn('maria')

    await duringSession('delete', `raise exception 'session delete failed'`, async () => {
      await expect(admin.dispatch('users:deactivate', { id })).resolves.toMatchObject({
        ok: false,
        error: { code: 'internal_error' }
      })
    })

    await expect(admin.dispatch('users:get', { id })).resolves.toMatchObject({
      data: { isActive: true }
    })
    await expect(theirs.dispatch('auth:get-session')).resolves.toMatchObject({
      data: { username: 'maria' }
    })
  })
})

describe('a session of a deactivated User', () => {
  it('does not work, even if it was never removed', async () => {
    const id = await createUser()
    const theirs = await signedIn('maria')
    await db.update(user).set({ banned: true }).where(eq(user.id, id))

    await expect(theirs.dispatch('auth:get-session')).resolves.toEqual({ ok: true, data: null })
  })
})

describe('a sign-in still in flight', () => {
  it.each([
    ['users:reset-password', { newPassword: 'a-brand-new-password' }],
    ['users:deactivate', {}]
  ])('does not outlive %s', async (channel, input) => {
    const id = await createUser()
    const theirs = startApp()

    // The password is already verified when the session takes its time to be written.
    await duringSession('insert', 'perform pg_sleep(1)', async () => {
      const signingIn = signIn(theirs, 'maria')
      await new Promise((resolve) => setTimeout(resolve, 500))

      await expect(admin.dispatch(channel, { id, ...input })).resolves.toMatchObject({ ok: true })
      await signingIn
    })

    expect(await db.select().from(session).where(eq(session.userId, id))).toEqual([])
    await expect(theirs.dispatch('auth:get-session')).resolves.toEqual({ ok: true, data: null })
  })
})

const calls: [string, (id: string) => unknown][] = [
  ['users:get', (id) => ({ id })],
  ['users:update', (id) => ({ id, name: 'Otro Nombre' })],
  ['users:deactivate', (id) => ({ id })],
  ['users:reactivate', (id) => ({ id })],
  ['users:reset-password', (id) => ({ id, newPassword: 'a-brand-new-password' })]
]

describe('an unknown User', () => {
  it.each(calls)('is not found by %s', async (channel, input) => {
    await expect(admin.dispatch(channel, input('no-such-user'))).resolves.toMatchObject({
      ok: false,
      error: { code: 'not_found' }
    })
  })
})

describe('guards', () => {
  const everyCall: typeof calls = [
    ...calls,
    ['users:list', () => ({})],
    ['users:create', () => newUser({ username: 'intruder' })]
  ]

  it.each(everyCall)('keeps %s to the Seeded Admin', async (channel, input) => {
    const id = await createUser()
    const stranger = startApp()

    await expect(stranger.dispatch(channel, input(id))).resolves.toMatchObject(unauthorized)

    await signIn(stranger, 'maria')
    await expect(stranger.dispatch(channel, input(id))).resolves.toMatchObject({
      ok: false,
      error: { code: 'forbidden', reason: 'password_change_required' }
    })

    await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, id))
    await expect(stranger.dispatch(channel, input(id))).resolves.toMatchObject({
      ok: false,
      error: { code: 'forbidden' }
    })
  })
})

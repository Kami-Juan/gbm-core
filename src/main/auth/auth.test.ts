import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { eq, sql } from 'drizzle-orm'
import { pino } from 'pino'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'

import { createDatabase } from '../db/client'
import { role, session, user } from '../db/schema'
import { runSeed } from '../db/seed/run-seed'
import { truncateAll } from '../db/truncate-all'
import { createProcedures } from '../modules'
import { createId } from '../platform/ids'
import { procedure } from '../platform/procedure'
import { createRouter, type Router } from '../platform/router'
import { createSessionStore, type SessionEncryption } from '../platform/session-store'
import { createAuth } from './auth'
import { createAuthGuards } from './auth.guard'

const logger = pino({ level: 'silent' })
const database = createDatabase(inject('testDatabaseUrl'), logger)
const { db } = database

const SECRET = 'test-secret-test-secret-test-secret'
const PASSWORD = 'initial-password'

// Stands in for Electron's safeStorage.
const encryption: SessionEncryption = {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async (value) => Buffer.from(value).reverse(),
  decryptStringAsync: async (value) => ({
    result: Buffer.from(value).reverse().toString(),
    shouldReEncrypt: false
  })
}

let userData: string

// One "run" of the app: building another over the same userData is a restart.
function startApp({ available = true, log = logger } = {}) {
  const sessionStore = createSessionStore({
    filePath: join(userData, 'auth.session'),
    encryption: { ...encryption, isAsyncEncryptionAvailable: async () => available },
    logger: log
  })
  const auth = createAuth(db, SECRET, log)
  const { requireAuth } = createAuthGuards({ auth, db, sessionStore })
  // Stands for any protected procedure of the app.
  const protectedProbe = procedure('test:protected')
    .use(requireAuth)
    .handler(async ({ ctx }) => ctx.user.username)

  return createRouter(
    [...createProcedures({ db, auth, authFor: () => auth, sessionStore }), protectedProbe],
    {
      logger
    }
  )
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
  userData = await mkdtemp(join(tmpdir(), 'gbm-auth-'))

  return () => rm(userData, { recursive: true, force: true })
})

afterAll(() => database.close())

const signIn = (app: Router, username = 'admin', password = PASSWORD) =>
  app.dispatch('auth:sign-in', { username, password })

const signedOut = { ok: true, data: null }

const unauthorized = { ok: false, error: { code: 'unauthorized' } }

const passwordChangeRequired = {
  ok: false,
  error: { code: 'forbidden', reason: 'password_change_required' }
}

async function createUser(username: string, { mustChangePassword = false } = {}) {
  const [userRole] = await db.select().from(role).where(eq(role.name, 'User'))

  await createAuth(db, SECRET, logger).api.createUser({
    body: {
      email: `${username}@gbm.com`,
      name: 'Maria Lopez',
      password: PASSWORD,
      role: 'user',
      data: { username, roleId: userRole?.id ?? createId(), mustChangePassword }
    }
  })
}

const sessionTokens = async () =>
  (await db.select({ token: session.token }).from(session)).map((row) => row.token)

async function adminSessionUser() {
  const [row] = await db
    .select({ id: user.id, roleId: role.id })
    .from(user)
    .innerJoin(role, eq(user.roleId, role.id))
    .where(eq(user.username, 'admin'))

  return {
    id: row?.id,
    username: 'admin',
    name: 'Administrador',
    isAdmin: true,
    role: { id: row?.roleId, name: 'Admin', isSystem: true },
    permissions: [
      'clients:read',
      'clients:create',
      'clients:update',
      'clients:delete',
      'projects:read',
      'projects:create',
      'projects:update',
      'projects:delete'
    ],
    mustChangePassword: false
  }
}

describe('auth:sign-in', () => {
  it('gives the Seeded Admin a sanitized Session User', async () => {
    const result = await startApp().dispatch('auth:sign-in', {
      username: 'admin',
      password: PASSWORD
    })

    // Exact match: no token, email, better-auth role, ban fields or hashes.
    expect(result).toStrictEqual({ ok: true, data: await adminSessionUser() })
  })
})

describe('auth:sign-in with other Users and wrong credentials', () => {
  it('summarizes the Role and Permissions of a non-admin User', async () => {
    await createUser('maria')

    await expect(signIn(startApp(), 'Maria')).resolves.toMatchObject({
      ok: true,
      data: {
        username: 'maria',
        isAdmin: false,
        role: { name: 'User', isSystem: false },
        permissions: ['clients:read', 'projects:read']
      }
    })
  })

  it.each([
    ['an unknown username', 'nobody', PASSWORD],
    ['a wrong password', 'admin', 'wrong-password'],
    ['a malformed username', 'no spaces allowed', PASSWORD],
    ['empty credentials', '', ''],
    ['an oversized password', 'admin', 'x'.repeat(500)]
  ])('answers %s with the same generic error', async (_case, username, password) => {
    const app = startApp()

    await expect(signIn(app, username, password)).resolves.toEqual({
      ok: false,
      error: {
        code: 'unauthorized',
        reason: 'invalid_credentials',
        message: 'Usuario o contraseña incorrectos.',
        requestId: expect.any(String)
      }
    })
    await expect(app.dispatch('auth:get-session')).resolves.toEqual(signedOut)
  })

  it('does not let a deactivated User in', async () => {
    await createUser('maria')
    await db.update(user).set({ banned: true }).where(eq(user.username, 'maria'))

    await expect(signIn(startApp(), 'maria')).resolves.toMatchObject({
      ok: false,
      error: { code: 'unauthorized', reason: 'invalid_credentials' }
    })
  })
})

describe('better-auth logging', () => {
  it('stays quiet when someone mistypes their credentials', async () => {
    const lines: string[] = []
    const log = pino({ level: 'trace' }, { write: (line: string) => lines.push(line) })
    const app = startApp({ log })

    await signIn(app, 'admin', 'wrong-password')
    await signIn(app, 'nobody', PASSWORD)

    expect(lines).toEqual([])
  })
})

describe('auth:get-session', () => {
  it('is null before signing in', async () => {
    await expect(startApp().dispatch('auth:get-session')).resolves.toEqual(signedOut)
  })

  it('survives a restart of the app', async () => {
    await signIn(startApp())

    await expect(startApp().dispatch('auth:get-session')).resolves.toStrictEqual({
      ok: true,
      data: await adminSessionUser()
    })
  })

  it('does not survive a restart without encryption, and warns about it', async () => {
    const lines: string[] = []
    const log = pino({ level: 'warn' }, { write: (line: string) => lines.push(line) })
    const app = startApp({ available: false, log })
    await signIn(app)

    // Still signed in until the app quits.
    await expect(app.dispatch('test:protected')).resolves.toEqual({ ok: true, data: 'admin' })
    await expect(startApp({ available: false }).dispatch('auth:get-session')).resolves.toEqual(
      signedOut
    )
    expect(lines.join('')).toContain('will not survive a restart')

    for (const token of await sessionTokens()) {
      expect(lines.join('')).not.toContain(token)
    }
  })

  it('never writes the token to disk in clear text', async () => {
    await signIn(startApp())
    const [token] = await sessionTokens()

    const saved = await readFile(join(userData, 'auth.session'), 'utf8')

    expect(saved).not.toContain(token)
  })

  it('forgets an expired session', async () => {
    const app = startApp()
    await signIn(app)
    await db.update(session).set({ expiresAt: new Date(Date.now() - 1000) })

    await expect(app.dispatch('auth:get-session')).resolves.toEqual(signedOut)
    await expect(access(join(userData, 'auth.session'))).rejects.toThrow()
  })

  it('renews a session used after a day, for seven more', async () => {
    const day = 24 * 60 * 60 * 1000
    const app = startApp()
    await signIn(app)
    await db.update(session).set({ expiresAt: new Date(Date.now() + 5 * day) })

    await app.dispatch('auth:get-session')

    const [renewed] = await db.select().from(session)
    expect(renewed?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6.9 * day)
    expect(renewed?.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 7 * day)
  })
})

describe('auth:sign-out', () => {
  it('revokes the session and clears the stored credentials', async () => {
    const app = startApp()
    await signIn(app)

    await expect(app.dispatch('auth:sign-out')).resolves.toMatchObject({ ok: true })

    expect(await sessionTokens()).toEqual([])
    await expect(access(join(userData, 'auth.session'))).rejects.toThrow()
    await expect(app.dispatch('test:protected')).resolves.toMatchObject(unauthorized)
    await expect(startApp().dispatch('auth:get-session')).resolves.toEqual(signedOut)
  })

  it('does not report success when the session could not be revoked', async () => {
    const lines: string[] = []
    const log = pino({ level: 'warn' }, { write: (line: string) => lines.push(line) })
    const app = startApp({ log })
    await signIn(app)
    const [token] = await sessionTokens()
    await db.execute(sql`
      create function keep_sessions() returns trigger language plpgsql
      as $$ begin raise exception 'delete refused'; end $$
    `)
    await db.execute(sql`
      create trigger keep_sessions before delete on session
      for each statement execute function keep_sessions()
    `)

    try {
      await expect(app.dispatch('auth:sign-out')).resolves.toMatchObject({
        ok: false,
        error: { code: 'internal_error' }
      })
    } finally {
      await db.execute(sql`drop function keep_sessions cascade`)
    }

    // better-auth swallowed the failure; the log is the only trace, without the token.
    expect(lines.join('')).toContain('Failed to delete session from database')
    expect(lines.join('')).toContain('delete refused')
    expect(lines.join('')).not.toContain(token)

    // Still signed in, so signing out can be retried.
    await expect(app.dispatch('auth:sign-out')).resolves.toMatchObject({ ok: true })
    expect(await sessionTokens()).toEqual([])
  })

  it('requires a session', async () => {
    await expect(startApp().dispatch('auth:sign-out')).resolves.toMatchObject(unauthorized)
  })
})

describe('pending password change', () => {
  const change = { currentPassword: PASSWORD, newPassword: 'a-brand-new-password' }

  async function signedInAsPending() {
    await createUser('maria', { mustChangePassword: true })
    const app = startApp()
    await signIn(app, 'maria')

    return app
  }

  it('blocks every protected procedure', async () => {
    const app = await signedInAsPending()

    await expect(app.dispatch('test:protected')).resolves.toMatchObject(passwordChangeRequired)
  })

  it('still lets the User get the session and sign out', async () => {
    const app = await signedInAsPending()

    await expect(app.dispatch('auth:get-session')).resolves.toMatchObject({
      ok: true,
      data: { username: 'maria', mustChangePassword: true }
    })
    await expect(app.dispatch('auth:sign-out')).resolves.toMatchObject({ ok: true })
  })

  it('is cleared by changing the password, keeping this session only', async () => {
    const app = await signedInAsPending()
    const elsewhere = createAuth(db, SECRET, logger)
    await elsewhere.api.signInUsername({ body: { username: 'maria', password: PASSWORD } })
    const before = await sessionTokens()

    const result = await app.dispatch('auth:change-password', change)

    expect(result).toStrictEqual({ ok: true, data: undefined })
    const after = await sessionTokens()
    expect(after).toHaveLength(1)
    expect(before).not.toContain(after[0])
    await expect(app.dispatch('test:protected')).resolves.toEqual({ ok: true, data: 'maria' })
    await expect(startApp().dispatch('auth:get-session')).resolves.toMatchObject({
      data: { mustChangePassword: false }
    })
    await expect(signIn(startApp(), 'maria', change.newPassword)).resolves.toMatchObject({
      ok: true
    })
    await expect(signIn(startApp(), 'maria', PASSWORD)).resolves.toMatchObject(unauthorized)
  })

  it('stays when the current password is wrong', async () => {
    const app = await signedInAsPending()

    await expect(
      app.dispatch('auth:change-password', { ...change, currentPassword: 'wrong-password' })
    ).resolves.toMatchObject({
      ok: false,
      error: {
        code: 'validation_error',
        details: { fields: { currentPassword: [expect.any(String)] } }
      }
    })
    await expect(app.dispatch('test:protected')).resolves.toMatchObject(passwordChangeRequired)
  })

  it.each([
    ['the same password', PASSWORD],
    ['a short password', 'short'],
    ['a password over 128 characters', 'x'.repeat(129)]
  ])('rejects %s as the new one', async (_case, newPassword) => {
    const app = await signedInAsPending()

    await expect(
      app.dispatch('auth:change-password', { currentPassword: PASSWORD, newPassword })
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'validation_error', details: { fields: { newPassword: expect.any(Array) } } }
    })
    await expect(app.dispatch('test:protected')).resolves.toMatchObject(passwordChangeRequired)
  })

  it('requires a session to change a password', async () => {
    await expect(startApp().dispatch('auth:change-password', change)).resolves.toMatchObject(
      unauthorized
    )
  })
})

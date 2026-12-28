// The whole backend from an empty database, as an operator and its Users go through it.
// The steps are one story: each one starts where the previous one ended.
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'

import { assertDatabaseReady } from './db/readiness'
import { runScript, seedEnv } from './db/run-script'
import { session } from './db/schema'
import { database, forbidden, signIn, startApp, succeedOn } from './modules/test-app'
import { captureLogger } from './platform/capture-logger'
import type { Router } from './platform/router'

const { db } = database

const PASSWORDS = {
  admin: 'acceptance-admin-password',
  recovered: 'acceptance-recovered-password',
  initial: 'acceptance-initial-password',
  chosen: 'acceptance-chosen-password',
  reset: 'acceptance-reset-password'
}

const { logger, output } = captureLogger()
let commandOutput = ''
const logs = () => output() + commandOutput
// Everything the operator or a developer could read, and every token ever issued.
const tokens = new Set<string>()

async function rememberTokens() {
  for (const { token } of await db.select({ token: session.token }).from(session)) {
    tokens.add(token)
  }
}

async function script(name: 'db:migrate' | 'db:seed', args: string[] = [], password = '') {
  const result = await runScript(name, {
    args,
    env: seedEnv(inject('testDatabaseUrl'), { SEED_ADMIN_PASSWORD: password || PASSWORDS.admin })
  })
  commandOutput += result.output
  expect(result.exitCode, result.output).toBe(0)
}

// Makes one kind of write fail for real, so that the app has to log a failed query.
async function whileInsertsFail(table: 'session' | 'user', work: () => Promise<unknown>) {
  await db.execute(
    sql.raw(`create function acceptance_fault() returns trigger language plpgsql
      as $$ begin raise exception 'insert refused'; end $$`)
  )
  await db.execute(
    sql.raw(`create trigger acceptance_fault before insert on "${table}"
      for each row execute function acceptance_fault()`)
  )

  try {
    await work()
  } finally {
    await db.execute(sql`drop function acceptance_fault() cascade`)
  }
}

const signedOut = { ok: true, data: null }
const rejected = { ok: false, error: { code: 'unauthorized', reason: 'invalid_credentials' } }
const conflict = (reason: string) => ({ ok: false, error: { code: 'conflict', reason } })

let admin: Router
let maria: Router
let roleId: string
let userId: string
let clientId: string
let projectId: string

beforeAll(async () => {
  // A database nobody has ever migrated. globalSetup guarantees it is a `_test` one.
  await db.execute(sql`drop schema if exists drizzle cascade`)
  await db.execute(sql`drop schema public cascade`)
  await db.execute(sql`create schema public`)
})

afterAll(() => database.close())

describe('backend acceptance', () => {
  it('refuses to boot until migrated and seeded', async () => {
    await expect(assertDatabaseReady(db)).rejects.toThrow(/npm run db:migrate/)
    await script('db:migrate')

    await expect(assertDatabaseReady(db)).rejects.toThrow(/npm run db:seed/)
    await script('db:seed')

    await expect(assertDatabaseReady(db)).resolves.toBeUndefined()
  }, 30_000)

  it('signs the Seeded Admin in', async () => {
    admin = startApp(logger)

    await expect(signIn(admin, 'admin', PASSWORDS.admin)).resolves.toMatchObject({
      ok: true,
      data: { isAdmin: true, mustChangePassword: false }
    })
    await rememberTokens()
  })

  it('creates a Role with some Permissions and a User holding it', async () => {
    ;({ id: roleId } = await succeedOn<{ id: string }>(admin, 'roles:create', {
      name: 'Coordinator',
      permissions: ['clients:read', 'clients:create', 'projects:read', 'projects:create']
    }))
    ;({ id: userId } = await succeedOn<{ id: string }>(admin, 'users:create', {
      username: 'maria',
      name: 'Maria Lopez',
      password: PASSWORDS.initial,
      roleId
    }))
  })

  it('forces the User to change the initial password', async () => {
    maria = startApp(logger)

    await expect(signIn(maria, 'maria', PASSWORDS.initial)).resolves.toMatchObject({
      ok: true,
      data: { isAdmin: false, mustChangePassword: true }
    })
    await expect(maria.dispatch('clients:list', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'forbidden', reason: 'password_change_required' }
    })

    await succeedOn(maria, 'auth:change-password', {
      currentPassword: PASSWORDS.initial,
      newPassword: PASSWORDS.chosen
    })

    await expect(maria.dispatch('auth:get-session')).resolves.toMatchObject({
      data: { username: 'maria', mustChangePassword: false }
    })
    await rememberTokens()
  })

  it('allows the User exactly what the Role grants', async () => {
    ;({ id: clientId } = await succeedOn<{ id: string }>(maria, 'clients:create', {
      name: 'Constructora Norte',
      contactEmail: 'obras@norte.example'
    }))
    ;({ id: projectId } = await succeedOn<{ id: string }>(maria, 'projects:create', {
      name: 'Casa Ribera',
      clientId,
      address: 'Calle 10 #20'
    }))
    await succeedOn(maria, 'clients:list', {})
    await succeedOn(maria, 'projects:get', { id: projectId })

    for (const [channel, input] of [
      ['clients:update', { id: clientId, name: 'Otro' }],
      ['clients:delete', { id: clientId }],
      ['projects:update', { id: projectId, status: 'active' }],
      ['projects:delete', { id: projectId }],
      // Never delegated, whatever the Role.
      ['users:list', {}],
      ['roles:list', {}]
    ] as const) {
      await expect(maria.dispatch(channel, input), channel).resolves.toMatchObject(forbidden)
    }
  })

  it('applies a Permission change on the next action', async () => {
    await succeedOn(admin, 'roles:update', {
      id: roleId,
      permissions: [
        'clients:read',
        'clients:delete',
        'projects:read',
        'projects:update',
        'projects:delete'
      ]
    })

    await expect(maria.dispatch('clients:create', { name: 'Otro' })).resolves.toMatchObject(
      forbidden
    )
  })

  it('walks the Project through its statuses', async () => {
    for (const status of ['active', 'on_hold', 'active', 'completed']) {
      await expect(
        maria.dispatch('projects:update', { id: projectId, status })
      ).resolves.toMatchObject({ ok: true, data: { status } })
    }

    await expect(
      maria.dispatch('projects:update', { id: projectId, status: 'active' })
    ).resolves.toMatchObject(conflict('invalid_status_transition'))
  })

  it('archives the Client only once its Project is archived', async () => {
    await expect(maria.dispatch('clients:delete', { id: clientId })).resolves.toMatchObject(
      conflict('client_has_projects')
    )

    await succeedOn(maria, 'projects:delete', { id: projectId })
    await succeedOn(maria, 'clients:delete', { id: clientId })

    for (const module of ['projects', 'clients']) {
      await expect(maria.dispatch(`${module}:list`, {})).resolves.toMatchObject({
        data: { total: 0 }
      })
    }
  })

  it('cuts the User off with a password reset', async () => {
    await succeedOn(admin, 'users:reset-password', { id: userId, newPassword: PASSWORDS.reset })

    await expect(maria.dispatch('auth:get-session')).resolves.toEqual(signedOut)
    await expect(signIn(maria, 'maria', PASSWORDS.chosen)).resolves.toMatchObject(rejected)
    await expect(signIn(maria, 'maria', PASSWORDS.reset)).resolves.toMatchObject({
      data: { mustChangePassword: true }
    })
    await rememberTokens()
  })

  it('cuts the User off with a deactivation', async () => {
    await succeedOn(admin, 'users:deactivate', { id: userId })

    await expect(maria.dispatch('auth:get-session')).resolves.toEqual(signedOut)
    await expect(signIn(maria, 'maria', PASSWORDS.reset)).resolves.toMatchObject(rejected)
  })

  it('recovers the Seeded Admin password from the command line', async () => {
    await script('db:seed', ['--reset-admin-password'], PASSWORDS.recovered)

    await expect(admin.dispatch('auth:get-session')).resolves.toEqual(signedOut)
    await expect(signIn(admin, 'admin', PASSWORDS.admin)).resolves.toMatchObject(rejected)
    await expect(signIn(admin, 'admin', PASSWORDS.recovered)).resolves.toMatchObject({ ok: true })
    await rememberTokens()
    await succeedOn(admin, 'auth:sign-out')
  }, 30_000)

  it('leaves no password, token or synthetic email in logs or command output', async () => {
    const failed = { ok: false, error: { code: 'internal_error' } }
    await signIn(admin, 'admin', PASSWORDS.recovered)
    await rememberTokens()

    // The failed statements carry a new session token and a new synthetic email.
    await whileInsertsFail('user', () =>
      expect(
        admin.dispatch('users:create', {
          username: 'pedro',
          name: 'Pedro Ruiz',
          password: PASSWORDS.initial,
          roleId
        })
      ).resolves.toMatchObject(failed)
    )
    await whileInsertsFail('session', () =>
      expect(signIn(startApp(logger), 'admin', PASSWORDS.recovered)).resolves.toMatchObject(failed)
    )

    expect(output()).toContain('insert refused')
    expect(output()).not.toMatch(/Failed query|insert into/i)
    expect(tokens.size).toBeGreaterThan(0)

    for (const secret of [...Object.values(PASSWORDS), ...tokens, '@gbm.com', 'Bearer ']) {
      expect(logs()).not.toContain(secret)
    }
  })
})

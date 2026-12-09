import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { eq, sql } from 'drizzle-orm'
import { pino } from 'pino'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'

import { createAuth } from '../../auth/auth'
import { createDatabase } from '../client'
import { account, role, rolePermission, session, user, usernameHistory } from '../schema'

const run = promisify(execFile)
const testDatabaseUrl = inject('testDatabaseUrl')
const database = createDatabase(testDatabaseUrl, pino({ level: 'silent' }))
const { db } = database

const SECRET = 'test-secret-test-secret-test-secret'
const PASSWORD = 'initial-password'

type SeedOptions = {
  args?: string[]
  env?: Record<string, string>
}

// Runs the real CLI, the way an operator does.
async function seed({ args = [], env = {} }: SeedOptions = {}) {
  try {
    const { stdout, stderr } = await run('npm', ['run', '--silent', 'db:seed', '--', ...args], {
      env: {
        ...process.env,
        DATABASE_URL: testDatabaseUrl,
        BETTER_AUTH_SECRET: SECRET,
        SEED_ADMIN_USERNAME: 'admin',
        SEED_ADMIN_PASSWORD: PASSWORD,
        SEED_ADMIN_NAME: 'Administrador',
        ...env
      }
    })

    return { exitCode: 0, output: stdout + stderr }
  } catch (error) {
    const failure = error as { code: number; stdout: string; stderr: string }

    return { exitCode: failure.code, output: failure.stdout + failure.stderr }
  }
}

function signIn(username: string, password: string) {
  return createAuth(db, SECRET).api.signInUsername({ body: { username, password } })
}

async function snapshot() {
  return {
    users: await db.select().from(user).orderBy(user.id),
    accounts: await db.select().from(account).orderBy(account.id),
    roles: await db.select().from(role).orderBy(role.id),
    permissions: await db
      .select()
      .from(rolePermission)
      .orderBy(rolePermission.roleId, rolePermission.permissionKey),
    history: await db.select().from(usernameHistory).orderBy(usernameHistory.id)
  }
}

async function insertUser(username: string) {
  const userRole = { id: 'role-staff', name: 'Staff' }
  await db.insert(role).values(userRole).onConflictDoNothing()
  await db.insert(user).values({
    id: `id-${username}`,
    name: 'Someone Else',
    email: `${username}@gbm.com`,
    username,
    roleId: userRole.id
  })
}

beforeEach(async () => {
  await db.execute(
    sql`truncate "user", session, account, verification, username_history, role, role_permission cascade`
  )
})

afterAll(() => database.close())

describe('db:seed', () => {
  it('creates both roles and the Seeded Admin on a fresh database', async () => {
    const result = await seed()

    expect(result.exitCode, result.output).toBe(0)

    const state = await snapshot()
    const adminRole = state.roles.find((row) => row.name === 'Admin')
    const userRole = state.roles.find((row) => row.name === 'User')

    expect(state.roles).toHaveLength(2)
    expect(adminRole?.isSystem).toBe(true)
    expect(userRole?.isSystem).toBe(false)
    expect(state.permissions).toEqual([
      { roleId: userRole?.id, permissionKey: 'clients:read' },
      { roleId: userRole?.id, permissionKey: 'projects:read' }
    ])
    expect(state.users).toMatchObject([
      {
        username: 'admin',
        name: 'Administrador',
        email: 'admin@gbm.com',
        role: 'admin',
        roleId: adminRole?.id,
        banned: false,
        mustChangePassword: false
      }
    ])
    expect(state.history).toMatchObject([{ userId: state.users[0]?.id, username: 'admin' }])
    await expect(signIn('admin', PASSWORD)).resolves.toMatchObject({ token: expect.any(String) })
  })

  it('changes nothing when run again', async () => {
    await seed()
    const before = await snapshot()

    const result = await seed({ env: { SEED_ADMIN_PASSWORD: 'another-password' } })

    expect(result.exitCode, result.output).toBe(0)
    expect(await snapshot()).toEqual(before)
  })

  it('does not overwrite edited permissions of the User role', async () => {
    await seed()
    await db.delete(rolePermission).where(eq(rolePermission.permissionKey, 'projects:read'))
    const before = await snapshot()

    await seed()

    expect(await snapshot()).toEqual(before)
  })

  it('does not recreate a User role the Seeded Admin renamed', async () => {
    await seed()
    await db.update(role).set({ name: 'Viewer' }).where(eq(role.name, 'User'))
    const before = await snapshot()

    await seed()

    expect(await snapshot()).toEqual(before)
  })

  it('lets the Seeded Admin sign in whatever the username casing', async () => {
    await seed()

    await expect(signIn('Admin', PASSWORD)).resolves.toMatchObject({ token: expect.any(String) })
  })

  it('resets the password, unbans and clears the pending change with the flag', async () => {
    await seed()
    await db
      .update(user)
      .set({ banned: true, banReason: 'x', mustChangePassword: true })
      .where(eq(user.username, 'admin'))

    const result = await seed({
      args: ['--reset-admin-password'],
      env: { SEED_ADMIN_PASSWORD: 'recovered-password' }
    })

    expect(result.exitCode, result.output).toBe(0)
    expect((await snapshot()).users).toMatchObject([
      { banned: false, banReason: null, banExpires: null, mustChangePassword: false }
    ])
    await expect(signIn('admin', 'recovered-password')).resolves.toBeDefined()
    await expect(signIn('admin', PASSWORD)).rejects.toThrow()
  })

  it('revokes the admin sessions when the password is reset', async () => {
    await seed()
    await signIn('admin', PASSWORD)

    await seed({ args: ['--reset-admin-password'] })

    expect(await db.select().from(session)).toEqual([])
  })

  it('refuses to promote an existing non-admin username', async () => {
    await insertUser('maria')

    const result = await seed({ env: { SEED_ADMIN_USERNAME: 'maria' } })

    expect(result.exitCode).not.toBe(0)
    expect(result.output).toMatch(/"maria" ya pertenece a un usuario que no es admin/)
    expect((await snapshot()).users).toMatchObject([{ username: 'maria', role: 'user' }])
  })

  it('refuses a username reserved in Username History', async () => {
    await insertUser('maria')
    await db
      .insert(usernameHistory)
      .values({ id: 'history-1', userId: 'id-maria', username: 'old.name' })

    const result = await seed({ env: { SEED_ADMIN_USERNAME: 'old.name' } })

    expect(result.exitCode).not.toBe(0)
    expect(result.output).toMatch(/"old\.name" está reservado/)
    // Nothing is half-created.
    expect((await snapshot()).roles).toMatchObject([{ name: 'Staff' }])
  })

  it('names the missing variables', async () => {
    const result = await seed({ env: { BETTER_AUTH_SECRET: '', SEED_ADMIN_PASSWORD: '' } })

    expect(result.exitCode).not.toBe(0)
    expect(result.output).toMatch(/BETTER_AUTH_SECRET/)
    expect(result.output).toMatch(/SEED_ADMIN_PASSWORD/)
  })

  it('rejects an unknown flag instead of ignoring it', async () => {
    const result = await seed({ args: ['--reset-admin-pasword'] })

    expect(result.exitCode).not.toBe(0)
    expect((await snapshot()).users).toEqual([])
  })

  it('asks for the migrations on an unmigrated database', async () => {
    // The maintenance database never receives the application tables.
    const unmigrated = new URL(testDatabaseUrl)
    unmigrated.pathname = '/postgres'

    const result = await seed({ env: { DATABASE_URL: unmigrated.href } })

    expect(result.exitCode).not.toBe(0)
    expect(result.output).toMatch(/npm run db:migrate/)
  })
})

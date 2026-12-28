// Test support: the real procedures behind the router, against gbm_core_test.
import { eq } from 'drizzle-orm'
import { type Logger, pino } from 'pino'
import { expect, inject } from 'vitest'

import { createAuth } from '../auth/auth'
import { createDatabase, type DbClient } from '../db/client'
import { role, user } from '../db/schema'
import { runSeed } from '../db/seed/run-seed'
import { truncateAll } from '../db/truncate-all'
import { createRouter, type Router } from '../platform/router'
import type { SessionStore } from '../platform/session-store'
import { createProcedures } from '.'

const logger = pino({ level: 'silent' })
export const database = createDatabase(inject('testDatabaseUrl'), logger)
const { db } = database

const SECRET = 'test-secret-test-secret-test-secret'
export const PASSWORD = 'initial-password'

// One signed-in "desktop": its own token, the shared database.
export function startApp(log: Logger = logger): Router {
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
  const authFor = (client: DbClient) => createAuth(client, SECRET, log)

  return createRouter(createProcedures({ db, authFor, sessionStore }), { logger: log })
}

export const signIn = (app: Router, username: string, password = PASSWORD) =>
  app.dispatch('auth:sign-in', { username, password })

// Empty but for the seed: the Seeded Admin and the two Roles.
export async function seedDatabase(): Promise<void> {
  await truncateAll(db)
  await runSeed(db, {
    secret: SECRET,
    username: 'admin',
    password: PASSWORD,
    name: 'Administrador',
    resetAdminPassword: false,
    logger
  })
}

export async function seededRoleId(name: string): Promise<string> {
  const [found] = await db.select({ id: role.id }).from(role).where(eq(role.name, name))

  if (!found) {
    throw new Error(`Missing seeded role ${name}`)
  }

  return found.id
}

// The result of a call the test needs to succeed.
export async function succeedOn<T>(app: Router, channel: string, input?: unknown): Promise<T> {
  const result = await app.dispatch(channel, input)

  if (!result.ok) {
    throw new Error(`${channel} failed: ${JSON.stringify(result.error)}`)
  }

  return result.data as T
}

export async function skipPasswordChange(userId: string): Promise<void> {
  await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, userId))
}

// A signed-in User, past the mandatory password change, holding the Role the admin gives.
export async function appWithRole(admin: Router, roleId: string): Promise<Router> {
  const { id } = await succeedOn<{ id: string }>(admin, 'users:create', {
    username: 'maria',
    name: 'Maria Lopez',
    password: PASSWORD,
    roleId
  })
  await skipPasswordChange(id)

  const app = startApp()
  await signIn(app, 'maria')

  return app
}

export async function appWithPermissions(admin: Router, permissions: string[]): Promise<Router> {
  const { id } = await succeedOn<{ id: string }>(admin, 'roles:create', {
    name: 'Tester',
    permissions
  })

  return appWithRole(admin, id)
}

export const forbidden = { ok: false, error: { code: 'forbidden', message: expect.any(String) } }

export const timestamp = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)

export const invalidField = (field: string) => ({
  ok: false,
  error: { code: 'validation_error', details: { fields: { [field]: expect.any(Array) } } }
})

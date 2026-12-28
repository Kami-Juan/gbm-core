import { eq, sql } from 'drizzle-orm'
import type { Logger } from 'pino'

import { createAuth } from '../../auth/auth'
import { createId } from '../../platform/ids'
import { withTransaction } from '../../platform/transaction'
import type { DbClient } from '../client'
import { role, rolePermission, session, user, usernameHistory } from '../schema'
import { ADMIN_ROLE, USER_ROLE } from './seed.data'

export type SeedInput = {
  secret: string
  username: string
  password: string
  name: string
  resetAdminPassword: boolean
  logger: Logger
}

export type SeedOutcome = {
  admin: 'created' | 'password-reset' | 'unchanged'
  username: string
}

// The only way to create or recover the Seeded Admin. All or nothing.
export function runSeed(db: DbClient, input: SeedInput): Promise<SeedOutcome> {
  return withTransaction(db, async (tx) => {
    const auth = createAuth(tx, input.secret, input.logger)
    const [admin] = await tx.select().from(user).where(eq(user.role, 'admin')).limit(1)

    await assertUsernameIsNotSomeoneElses(tx, input.username, admin?.id)

    if (!admin) {
      // Roles are seeded once, with the admin: later renames and deletes stick.
      const adminRoleId = await ensureAdminRole(tx)
      await ensureUserRole(tx)

      const created = await auth.api.createUser({
        body: {
          // Hidden, only because better-auth requires a unique email.
          email: `${input.username}@gbm.com`,
          name: input.name,
          password: input.password,
          role: 'admin',
          data: { username: input.username, roleId: adminRoleId, mustChangePassword: false }
        }
      })
      await tx
        .insert(usernameHistory)
        .values({ id: createId(), userId: created.user.id, username: input.username })

      return { admin: 'created', username: input.username }
    }

    if (!input.resetAdminPassword) {
      return { admin: 'unchanged', username: admin.username }
    }

    // The one deliberate use of better-auth internals: no admin session exists here.
    const context = await auth.$context
    await context.internalAdapter.updatePassword(
      admin.id,
      await context.password.hash(input.password)
    )
    await tx
      .update(user)
      .set({ banned: false, banReason: null, banExpires: null, mustChangePassword: false })
      .where(eq(user.id, admin.id))
    await tx.delete(session).where(eq(session.userId, admin.id))

    return { admin: 'password-reset', username: admin.username }
  })
}

// Never promote or reuse: the configured username is free or already the admin's.
async function assertUsernameIsNotSomeoneElses(
  db: DbClient,
  username: string,
  adminId: string | undefined
): Promise<void> {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username))
    .limit(1)

  if (owner && owner.id !== adminId) {
    throw new Error(`El username "${username}" ya pertenece a un usuario que no es admin.`)
  }

  const [reservation] = await db
    .select({ userId: usernameHistory.userId })
    .from(usernameHistory)
    .where(eq(sql`lower(${usernameHistory.username})`, username))
    .limit(1)

  if (reservation && reservation.userId !== adminId) {
    throw new Error(`El username "${username}" está reservado en el historial de usernames.`)
  }
}

async function ensureAdminRole(db: DbClient): Promise<string> {
  const [existing] = await db.select().from(role).where(eq(role.isSystem, true)).limit(1)

  if (existing) {
    return existing.id
  }

  const id = createId()
  await db.insert(role).values({ id, ...ADMIN_ROLE, isSystem: true })

  return id
}

// An existing role is left as the Seeded Admin edited it.
async function ensureUserRole(db: DbClient): Promise<void> {
  const { permissions, ...values } = USER_ROLE
  const [existing] = await db
    .select({ id: role.id })
    .from(role)
    .where(eq(sql`lower(${role.name})`, values.name.toLowerCase()))
    .limit(1)

  if (existing) {
    return
  }

  const id = createId()
  await db.insert(role).values({ id, ...values })
  await db
    .insert(rolePermission)
    .values(permissions.map((permissionKey) => ({ roleId: id, permissionKey })))
}

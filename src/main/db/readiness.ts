import { and, eq, sql } from 'drizzle-orm'

import type { DbClient } from './client'
import { role, user } from './schema'

// Each slice that adds a table the app cannot run without lists it here.
const REQUIRED_TABLES = [
  'user',
  'session',
  'account',
  'verification',
  'username_history',
  'role',
  'role_permission'
]

export async function assertMigrated(db: DbClient): Promise<void> {
  for (const table of REQUIRED_TABLES) {
    const { rows } = await db.execute(
      sql`select to_regclass(${`public."${table}"`}) is not null as present`
    )

    if (rows[0]?.present !== true) {
      throw new Error(`La base de datos no tiene la tabla "${table}". Ejecuta npm run db:migrate.`)
    }
  }
}

// Boot never migrates or seeds; it only refuses to start without them.
export async function assertDatabaseReady(db: DbClient): Promise<void> {
  await assertMigrated(db)

  const admins = await db
    .select({ id: user.id })
    .from(user)
    .innerJoin(role, eq(user.roleId, role.id))
    .where(and(eq(user.role, 'admin'), eq(role.isSystem, true)))
    .limit(1)

  if (admins.length === 0) {
    throw new Error('No existe un usuario administrador. Ejecuta npm run db:seed.')
  }
}

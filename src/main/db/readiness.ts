import { and, eq, getTableName, sql } from 'drizzle-orm'

import type { DbClient } from './client'
import { role, user } from './schema'
import { tables } from './tables'

export async function assertMigrated(db: DbClient): Promise<void> {
  for (const table of tables.map((entry) => getTableName(entry))) {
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

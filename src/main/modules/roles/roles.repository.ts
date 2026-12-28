// Writes and lookups on the tables the module owns.
import type { Permission } from '@shared/permissions'
import { and, eq, ne, sql } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { role, rolePermission } from '../../db/schema'
import { createId } from '../../platform/ids'

export type RolesRepository = ReturnType<typeof createRolesRepository>

export function createRolesRepository(db: DbClient) {
  return {
    // Holds the row: until the transaction ends, no User can be given this Role.
    async lockRole(id: string, tx: DbClient) {
      const [found] = await tx
        .select({ isSystem: role.isSystem })
        .from(role)
        .where(eq(role.id, id))
        .for('update')

      return found
    },

    // Held until the transaction ends, so two requests cannot both find it free.
    async lockName(name: string, tx: DbClient): Promise<void> {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('role:' || lower(${name})))`)
    },

    async isNameInUse(name: string, exceptId?: string, tx: DbClient = db): Promise<boolean> {
      const found = await tx
        .select({ id: role.id })
        .from(role)
        .where(
          and(
            eq(sql`lower(${role.name})`, sql`lower(${name})`),
            exceptId === undefined ? undefined : ne(role.id, exceptId)
          )
        )

      return found.length > 0
    },

    async insert(
      values: { name: string; description: string | null },
      tx: DbClient = db
    ): Promise<string> {
      const id = createId()
      await tx.insert(role).values({ id, ...values })

      return id
    },

    async update(
      id: string,
      values: { name?: string; description?: string | null },
      tx: DbClient = db
    ): Promise<void> {
      // Set here so that a change of Permissions alone also moves it.
      await tx
        .update(role)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(role.id, id))
    },

    // Its Permissions go with it (cascade).
    async delete(id: string, tx: DbClient = db): Promise<void> {
      await tx.delete(role).where(eq(role.id, id))
    },

    async setPermissions(
      roleId: string,
      permissions: Permission[],
      tx: DbClient = db
    ): Promise<void> {
      await tx.delete(rolePermission).where(eq(rolePermission.roleId, roleId))

      if (permissions.length > 0) {
        await tx
          .insert(rolePermission)
          .values(permissions.map((permissionKey) => ({ roleId, permissionKey })))
      }
    }
  }
}

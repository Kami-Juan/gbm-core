// Read-only: the Role and Permissions behind a signed-in User.
import { type Permission, PERMISSIONS } from '@shared/permissions'
import { eq } from 'drizzle-orm'

import type { DbClient } from '../db/client'
import { role, rolePermission } from '../db/schema'

export type RoleAccess = {
  role: { id: string; name: string; isSystem: boolean }
  permissions: Permission[]
}

export async function findRoleAccess(db: DbClient, roleId: string): Promise<RoleAccess> {
  const [found] = await db
    .select({ id: role.id, name: role.name, isSystem: role.isSystem })
    .from(role)
    .where(eq(role.id, roleId))

  if (!found) {
    // The foreign key on user.role_id makes this unreachable.
    throw new Error(`Role not found: ${roleId}`)
  }

  const granted = await db
    .select({ key: rolePermission.permissionKey })
    .from(rolePermission)
    .where(eq(rolePermission.roleId, roleId))
  const keys = new Set(granted.map((row) => row.key))

  // A system Role has every Permission; keys the code no longer defines are dropped.
  return {
    role: found,
    permissions: PERMISSIONS.filter((permission) => found.isSystem || keys.has(permission))
  }
}

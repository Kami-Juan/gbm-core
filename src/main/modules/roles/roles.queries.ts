// Read-only: Roles with their Permissions and the Users (owned by that module) who have them.
import type { Paginated } from '@shared/contracts/common.contract'
import type { ListRolesQuery, RoleDetail, RoleSummary } from '@shared/contracts/roles.contract'
import { PERMISSIONS } from '@shared/permissions'
import { count, eq, inArray } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { role, rolePermission, user } from '../../db/schema'
import { buildOrderBy, paginate, searchCondition } from '../../platform/pagination'

type RoleRow = typeof role.$inferSelect

export async function countUsers(db: DbClient, roleIds: string[]): Promise<Map<string, number>> {
  const rows = await db
    .select({ roleId: user.roleId, total: count() })
    .from(user)
    .where(inArray(user.roleId, roleIds))
    .groupBy(user.roleId)

  return new Map(rows.map((row) => [row.roleId, row.total]))
}

// A system Role has every Permission; keys the code no longer defines are dropped.
async function findPermissions(db: DbClient, roles: RoleRow[]) {
  const rows = await db
    .select()
    .from(rolePermission)
    .where(
      inArray(
        rolePermission.roleId,
        roles.map((row) => row.id)
      )
    )

  return new Map(
    roles.map((found) => {
      const keys = new Set(
        rows.filter((row) => row.roleId === found.id).map((row) => row.permissionKey)
      )

      return [found.id, PERMISSIONS.filter((key) => found.isSystem || keys.has(key))]
    })
  )
}

async function toDetails(db: DbClient, roles: RoleRow[]): Promise<RoleDetail[]> {
  // One at a time: inside a transaction both share a single connection.
  const permissions = await findPermissions(db, roles)
  const users = await countUsers(
    db,
    roles.map((row) => row.id)
  )

  return roles.map((row) => {
    const granted = permissions.get(row.id) ?? []

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      permissionCount: granted.length,
      userCount: users.get(row.id) ?? 0,
      permissions: granted,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    }
  })
}

export async function findRoleDetail(db: DbClient, id: string): Promise<RoleDetail | null> {
  const found = await db.select().from(role).where(eq(role.id, id))
  const [detail] = await toDetails(db, found)

  return detail ?? null
}

const SORT_COLUMNS = { name: role.name, createdAt: role.createdAt }

export function listRoles(db: DbClient, query: ListRolesQuery): Promise<Paginated<RoleSummary>> {
  const { search, sortBy, sortDirection } = query
  const where = searchCondition([role.name, role.description], search)

  return paginate(
    query,
    async () => {
      const [found] = await db.select({ total: count() }).from(role).where(where)

      return found?.total ?? 0
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select()
        .from(role)
        .where(where)
        .orderBy(...buildOrderBy(SORT_COLUMNS[sortBy], role.id, sortDirection))
        .limit(limit)
        .offset(offset)
      const details = await toDetails(db, rows)

      return details.map(
        ({ permissions: _permissions, updatedAt: _updatedAt, ...summary }) => summary
      )
    }
  )
}

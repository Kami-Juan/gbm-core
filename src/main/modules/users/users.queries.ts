// Read-only: Users joined to their Role (owned by the roles module). Writes nothing, but
// can lock a Role row against deletion.
import type { Paginated } from '@shared/contracts/common.contract'
import type { ListUsersQuery, UserDetail, UserSummary } from '@shared/contracts/users.contract'
import { and, count, eq } from 'drizzle-orm'
import type { SelectResultFields } from 'drizzle-orm/query-builders/select.types'

import type { DbClient } from '../../db/client'
import { role, user } from '../../db/schema'
import { buildOrderBy, paginate, searchCondition } from '../../platform/pagination'

// Named columns only, so email, better-auth role and ban fields cannot leak.
const summaryColumns = {
  id: user.id,
  username: user.username,
  name: user.name,
  roleId: role.id,
  roleName: role.name,
  roleIsSystem: role.isSystem,
  banned: user.banned,
  createdAt: user.createdAt
}

type SummaryRow = SelectResultFields<typeof summaryColumns>

function toSummary(row: SummaryRow): UserSummary {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    role: { id: row.roleId, name: row.roleName, isSystem: row.roleIsSystem },
    isActive: !row.banned,
    createdAt: row.createdAt.toISOString()
  }
}

export async function findUserDetail(db: DbClient, id: string): Promise<UserDetail | null> {
  const [row] = await db
    .select({
      ...summaryColumns,
      mustChangePassword: user.mustChangePassword,
      updatedAt: user.updatedAt
    })
    .from(user)
    .innerJoin(role, eq(user.roleId, role.id))
    .where(eq(user.id, id))

  if (!row) {
    return null
  }

  return {
    ...toSummary(row),
    roleId: row.roleId,
    mustChangePassword: row.mustChangePassword,
    updatedAt: row.updatedAt.toISOString()
  }
}

const SORT_COLUMNS = { name: user.name, username: user.username, createdAt: user.createdAt }

export function listUsers(db: DbClient, query: ListUsersQuery): Promise<Paginated<UserSummary>> {
  const { search, sortBy, sortDirection, isActive, roleId } = query
  const where = and(
    searchCondition([user.name, user.username], search),
    isActive === undefined ? undefined : eq(user.banned, !isActive),
    roleId === undefined ? undefined : eq(user.roleId, roleId)
  )

  return paginate(
    query,
    async () => {
      const [found] = await db.select({ total: count() }).from(user).where(where)

      return found?.total ?? 0
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select(summaryColumns)
        .from(user)
        .innerJoin(role, eq(user.roleId, role.id))
        .where(where)
        .orderBy(...buildOrderBy(SORT_COLUMNS[sortBy], user.id, sortDirection))
        .limit(limit)
        .offset(offset)

      return rows.map(toSummary)
    }
  )
}

const selectRole = (db: DbClient, id: string) =>
  db.select({ isSystem: role.isSystem }).from(role).where(eq(role.id, id))

export async function findRole(db: DbClient, id: string) {
  const [found] = await selectRole(db, id)

  return found
}

// Share lock until the transaction ends: the Role cannot be deleted while being assigned.
export async function shareLockRole(tx: DbClient, id: string) {
  const [found] = await selectRole(tx, id).for('key share')

  return found
}

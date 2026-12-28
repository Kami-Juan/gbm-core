// What every list shares: paging, a stable order and a literal text search.
import type { ListQuery, Paginated } from '@shared/contracts/common.contract'
import { asc, desc, ilike, or, type SQL, sql } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

// Undefined when there is nothing to search for, so `and()` skips it.
export function searchCondition(columns: PgColumn[], search: string | undefined): SQL | undefined {
  if (!search) {
    return undefined
  }

  // The user's `%`, `_` and `\` are text to find, not wildcards.
  const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`

  return or(...columns.map((column) => ilike(column, pattern)))
}

// The server's own collation is bytewise: it would put "alfa" after "Zeta".
export function alphabetical(column: PgColumn): SQL {
  return sql`${column} collate "und-x-icu"`
}

// `column` comes from the module's whitelist; the id settles ties.
export function buildOrderBy(
  column: PgColumn | SQL,
  id: PgColumn,
  direction: 'asc' | 'desc'
): SQL[] {
  const order = direction === 'asc' ? asc : desc

  return [order(column), order(id)]
}

export async function paginate<T>(
  { page, pageSize }: Required<Pick<ListQuery<string>, 'page' | 'pageSize'>>,
  count: () => Promise<number>,
  items: (window: { limit: number; offset: number }) => Promise<T[]>
): Promise<Paginated<T>> {
  const [total, found] = await Promise.all([
    count(),
    items({ limit: pageSize, offset: (page - 1) * pageSize })
  ])

  return { items: found, page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
}

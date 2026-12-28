// Read-only: Clients that are not archived.
import type {
  ClientDetail,
  ClientSummary,
  ListClientsQuery
} from '@shared/contracts/clients.contract'
import type { Paginated } from '@shared/contracts/common.contract'
import { and, count, eq, isNull, sql } from 'drizzle-orm'
import type { SelectResultFields } from 'drizzle-orm/query-builders/select.types'

import type { DbClient } from '../../db/client'
import { client } from '../../db/schema'
import { buildOrderBy, paginate, searchCondition } from '../../platform/pagination'

const active = isNull(client.deletedAt)

const summaryColumns = {
  id: client.id,
  name: client.name,
  contactName: client.contactName,
  contactEmail: client.contactEmail,
  contactPhone: client.contactPhone,
  createdAt: client.createdAt,
  updatedAt: client.updatedAt
}

type SummaryRow = SelectResultFields<typeof summaryColumns>

function toSummary({ createdAt, updatedAt, ...row }: SummaryRow): ClientSummary {
  return { ...row, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() }
}

export async function findClientDetail(db: DbClient, id: string): Promise<ClientDetail | null> {
  const [row] = await db
    .select({ ...summaryColumns, notes: client.notes })
    .from(client)
    .where(and(eq(client.id, id), active))

  if (!row) {
    return null
  }

  const { notes, ...summary } = row

  return { ...toSummary(summary), notes }
}

// The server's own collation is bytewise: it would put "alfa" after "Zeta".
const alphabetical = (column: typeof client.name | typeof client.contactName) =>
  sql`${column} collate "und-x-icu"`

const SORT_COLUMNS = {
  name: alphabetical(client.name),
  contactName: alphabetical(client.contactName),
  createdAt: client.createdAt
}

export function listClients(
  db: DbClient,
  query: ListClientsQuery
): Promise<Paginated<ClientSummary>> {
  const { search, sortBy, sortDirection } = query
  const searched = [client.name, client.contactName, client.contactEmail, client.contactPhone]
  const where = and(active, searchCondition(searched, search))

  return paginate(
    query,
    async () => {
      const [found] = await db.select({ total: count() }).from(client).where(where)

      return found?.total ?? 0
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select(summaryColumns)
        .from(client)
        .where(where)
        .orderBy(...buildOrderBy(SORT_COLUMNS[sortBy], client.id, sortDirection))
        .limit(limit)
        .offset(offset)

      return rows.map(toSummary)
    }
  )
}

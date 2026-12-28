// Read-only: Clients that are not archived, and whether Projects (owned by the projects
// module) still depend on one.
import type {
  ClientDetail,
  ClientSummary,
  ListClientsQuery
} from '@shared/contracts/clients.contract'
import type { Paginated } from '@shared/contracts/common.contract'
import { and, count, eq, isNull } from 'drizzle-orm'
import type { SelectResultFields } from 'drizzle-orm/query-builders/select.types'

import type { DbClient } from '../../db/client'
import { client, project } from '../../db/schema'
import { alphabetical, buildOrderBy, paginate, searchCondition } from '../../platform/pagination'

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

// Whatever its Project Status: only archiving a Project releases its Client.
export async function hasUnarchivedProjects(db: DbClient, clientId: string): Promise<boolean> {
  const found = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.clientId, clientId), isNull(project.deletedAt)))
    .limit(1)

  return found.length > 0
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

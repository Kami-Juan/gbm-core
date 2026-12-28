// Read-only: Projects that are not archived, joined to their Client and creator. Writes
// nothing, but can lock a Client row against archiving.
import type { Paginated } from '@shared/contracts/common.contract'
import type {
  ListProjectsQuery,
  ProjectDetail,
  ProjectSummary
} from '@shared/contracts/projects.contract'
import { and, count, eq, isNull } from 'drizzle-orm'
import type { SelectResultFields } from 'drizzle-orm/query-builders/select.types'

import type { DbClient } from '../../db/client'
import { client, project, user } from '../../db/schema'
import { alphabetical, buildOrderBy, paginate, searchCondition } from '../../platform/pagination'

const notArchived = isNull(project.deletedAt)

const summaryColumns = {
  id: project.id,
  name: project.name,
  clientId: client.id,
  clientName: client.name,
  status: project.status,
  startDate: project.startDate,
  endDate: project.endDate,
  createdAt: project.createdAt
}

type SummaryRow = SelectResultFields<typeof summaryColumns>

function toSummary({ clientId, clientName, createdAt, ...row }: SummaryRow): ProjectSummary {
  return {
    ...row,
    client: { id: clientId, name: clientName },
    createdAt: createdAt.toISOString()
  }
}

export async function findProjectDetail(db: DbClient, id: string): Promise<ProjectDetail | null> {
  const [row] = await db
    .select({
      ...summaryColumns,
      address: project.address,
      description: project.description,
      creatorId: user.id,
      creatorName: user.name,
      updatedAt: project.updatedAt
    })
    .from(project)
    .innerJoin(client, eq(project.clientId, client.id))
    .innerJoin(user, eq(project.createdBy, user.id))
    .where(and(eq(project.id, id), notArchived))

  if (!row) {
    return null
  }

  const { address, description, creatorId, creatorName, updatedAt, ...summary } = row

  return {
    ...toSummary(summary),
    address,
    description,
    createdBy: { id: creatorId, name: creatorName },
    updatedAt: updatedAt.toISOString()
  }
}

const SORT_COLUMNS = {
  name: alphabetical(project.name),
  // The enum's own order: the life cycle.
  status: project.status,
  startDate: project.startDate,
  createdAt: project.createdAt
}

export function listProjects(
  db: DbClient,
  query: ListProjectsQuery
): Promise<Paginated<ProjectSummary>> {
  const { search, sortBy, sortDirection, clientId, status } = query
  const where = and(
    notArchived,
    searchCondition([project.name, project.address, project.description], search),
    clientId === undefined ? undefined : eq(project.clientId, clientId),
    status === undefined ? undefined : eq(project.status, status)
  )

  return paginate(
    query,
    async () => {
      const [found] = await db.select({ total: count() }).from(project).where(where)

      return found?.total ?? 0
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select(summaryColumns)
        .from(project)
        .innerJoin(client, eq(project.clientId, client.id))
        .where(where)
        .orderBy(...buildOrderBy(SORT_COLUMNS[sortBy], project.id, sortDirection))
        .limit(limit)
        .offset(offset)

      return rows.map(toSummary)
    }
  )
}

// Share lock until the transaction ends, so the Client cannot be archived while it gains
// a Project. False when missing or archived.
export async function shareLockClient(tx: DbClient, id: string): Promise<boolean> {
  const found = await tx
    .select({ id: client.id })
    .from(client)
    .where(and(eq(client.id, id), isNull(client.deletedAt)))
    .for('key share')

  return found.length > 0
}

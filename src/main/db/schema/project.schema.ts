import { sql } from 'drizzle-orm'
import { check, date, index, pgEnum, pgTable, text } from 'drizzle-orm/pg-core'

import { PROJECT_STATUSES } from '../../../shared/contracts/projects.contract'
import { user } from './auth.schema'
import { client } from './client.schema'
import { timestamps, timestamptz } from './columns'

export const projectStatus = pgEnum('project_status', PROJECT_STATUSES)

export const project = pgTable(
  'project',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    clientId: text('client_id')
      .notNull()
      .references(() => client.id, { onDelete: 'restrict' }),
    address: text('address').notNull(),
    description: text('description'),
    status: projectStatus('status').notNull().default('draft'),
    startDate: date('start_date'),
    endDate: date('end_date'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    ...timestamps,
    // Archived, not removed.
    deletedAt: timestamptz('deleted_at')
  },
  (table) => [
    check(
      'project_dates_in_order',
      sql`${table.endDate} is null or ${table.startDate} is null or ${table.endDate} >= ${table.startDate}`
    ),
    index('project_client_id_index').on(table.clientId),
    index('project_status_index').on(table.status),
    index('project_created_by_index').on(table.createdBy),
    index('project_deleted_at_index').on(table.deletedAt)
  ]
)

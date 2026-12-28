import { sql } from 'drizzle-orm'
import { index, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'

import { timestamps, timestamptz } from './columns'

export const client = pgTable(
  'client',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    contactEmail: text('contact_email'),
    contactPhone: text('contact_phone'),
    notes: text('notes'),
    ...timestamps,
    // Archived, not removed.
    deletedAt: timestamptz('deleted_at')
  },
  (table) => [
    uniqueIndex('client_name_lower_unique')
      .on(sql`lower(${table.name})`)
      .where(sql`${table.deletedAt} is null`),
    index('client_deleted_at_index').on(table.deletedAt)
  ]
)

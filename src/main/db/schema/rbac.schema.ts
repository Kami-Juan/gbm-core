import { sql } from 'drizzle-orm'
import { boolean, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core'

import { timestamps } from './columns'

export const role = pgTable(
  'role',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    isSystem: boolean('is_system').notNull().default(false),
    ...timestamps
  },
  (table) => [uniqueIndex('role_name_lower_unique').on(sql`lower(${table.name})`)]
)

export const rolePermission = pgTable(
  'role_permission',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => role.id, { onDelete: 'cascade' }),
    permissionKey: text('permission_key').notNull()
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionKey] })]
)

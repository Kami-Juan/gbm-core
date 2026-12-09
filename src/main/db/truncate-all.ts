import { sql } from 'drizzle-orm'

import type { DbClient } from './client'
import { tables } from './tables'

// Test support: empties gbm_core_test between tests.
export async function truncateAll(db: DbClient): Promise<void> {
  await db.execute(sql`truncate ${sql.join(tables, sql`, `)} cascade`)
}

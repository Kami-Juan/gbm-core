import type { SystemHealth } from '@shared/contracts/system.contract'
import { sql } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { type Procedure, procedure } from '../../platform/procedure'

// Owns no tables, so it has no repository or service: it only pings the database.
export function systemProcedures(db: DbClient): Procedure[] {
  const health = procedure('system:health').handler(async (): Promise<SystemHealth> => {
    await db.execute(sql`select 1`)

    return { ok: true }
  })

  return [health]
}

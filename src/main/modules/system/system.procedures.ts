import type { SystemHealth } from '@shared/contracts/system.contract'
import { sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

import { type Procedure, procedure } from '../../platform/procedure'

export function systemProcedures(db: NodePgDatabase): Procedure[] {
  const health = procedure('system:health').handler(async (): Promise<SystemHealth> => {
    await db.execute(sql`select 1`)

    return { ok: true }
  })

  return [health]
}

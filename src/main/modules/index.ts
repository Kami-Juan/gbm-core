import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

import type { Procedure } from '../platform/procedure'
import { systemProcedures } from './system/system.procedures'

// Composition root: build each module in dependency order and list its procedures.
export function createProcedures({ db }: { db: NodePgDatabase }): Procedure[] {
  return [...systemProcedures(db)]
}

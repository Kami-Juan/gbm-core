import type { DbClient } from '../db/client'
import type { Procedure } from '../platform/procedure'
import { systemProcedures } from './system/system.procedures'

// Composition root: build each module in dependency order and list its procedures.
export function createProcedures({ db }: { db: DbClient }): Procedure[] {
  return [...systemProcedures(db)]
}

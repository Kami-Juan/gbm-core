import type { Auth } from '../auth/auth'
import { authProcedures } from '../auth/auth.procedures'
import type { DbClient } from '../db/client'
import type { Procedure } from '../platform/procedure'
import type { SessionStore } from '../platform/session-store'
import { systemProcedures } from './system/system.procedures'

// Composition root: build each module in dependency order and list its procedures.
export function createProcedures(dependencies: {
  db: DbClient
  auth: Auth
  sessionStore: SessionStore
}): Procedure[] {
  return [...systemProcedures(dependencies.db), ...authProcedures(dependencies)]
}

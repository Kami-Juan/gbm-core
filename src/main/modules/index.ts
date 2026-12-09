import type { AuthDependencies } from '../auth/auth.guard'
import { authProcedures } from '../auth/auth.procedures'
import type { Procedure } from '../platform/procedure'
import { systemProcedures } from './system/system.procedures'

// Composition root: build each module in dependency order and list its procedures.
export function createProcedures(dependencies: AuthDependencies): Procedure[] {
  return [...systemProcedures(dependencies.db), ...authProcedures(dependencies)]
}

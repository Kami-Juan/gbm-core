import type { AuthFactory } from '../auth/auth'
import type { AuthDependencies } from '../auth/auth.guard'
import { authProcedures } from '../auth/auth.procedures'
import type { Procedure } from '../platform/procedure'
import { systemProcedures } from './system/system.procedures'
import { usersProcedures } from './users/users.procedures'
import { createUsersRepository } from './users/users.repository'
import { createUsersService } from './users/users.service'

// Composition root: build each module in dependency order and list its procedures.
export function createProcedures({
  db,
  authFor,
  sessionStore
}: Omit<AuthDependencies, 'auth'> & { authFor: AuthFactory }): Procedure[] {
  const dependencies = { auth: authFor(db), db, sessionStore }
  const usersService = createUsersService({ db, authFor, users: createUsersRepository(db) })

  return [
    ...systemProcedures(db),
    ...authProcedures(dependencies, authFor),
    ...usersProcedures(dependencies, usersService)
  ]
}

import type { AuthFactory } from '../auth/auth'
import type { AuthDependencies } from '../auth/auth.guard'
import { authProcedures } from '../auth/auth.procedures'
import type { Procedure } from '../platform/procedure'
import { clientsProcedures } from './clients/clients.procedures'
import { createClientsRepository } from './clients/clients.repository'
import { createClientsService } from './clients/clients.service'
import { projectsProcedures } from './projects/projects.procedures'
import { createProjectsRepository } from './projects/projects.repository'
import { createProjectsService } from './projects/projects.service'
import { rolesProcedures } from './roles/roles.procedures'
import { createRolesRepository } from './roles/roles.repository'
import { createRolesService } from './roles/roles.service'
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

  const rolesService = createRolesService({ db, roles: createRolesRepository(db) })
  const clientsService = createClientsService({ db, clients: createClientsRepository(db) })

  const projectsService = createProjectsService({ db, projects: createProjectsRepository(db) })

  return [
    ...systemProcedures(db),
    ...authProcedures(dependencies, authFor),
    ...usersProcedures(dependencies, usersService),
    ...rolesProcedures(dependencies, rolesService),
    ...clientsProcedures(dependencies, clientsService),
    ...projectsProcedures(dependencies, projectsService)
  ]
}

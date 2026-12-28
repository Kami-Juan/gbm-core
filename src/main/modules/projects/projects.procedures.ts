import {
  createProjectInput,
  listProjectsQuery,
  projectIdInput,
  updateProjectInput
} from '@shared/contracts/projects.contract'

import { type AuthDependencies, createAuthGuards, requirePermission } from '../../auth/auth.guard'
import { type Procedure, procedure } from '../../platform/procedure'
import type { ProjectsService } from './projects.service'

export function projectsProcedures(
  dependencies: AuthDependencies,
  projects: ProjectsService
): Procedure[] {
  const { requireAuth } = createAuthGuards(dependencies)

  const list = procedure('projects:list')
    .input(listProjectsQuery)
    .use(requireAuth)
    .use(requirePermission('projects:read'))
    .handler(({ input }) => projects.list(input))

  const get = procedure('projects:get')
    .input(projectIdInput)
    .use(requireAuth)
    .use(requirePermission('projects:read'))
    .handler(({ input }) => projects.get(input.id))

  const create = procedure('projects:create')
    .input(createProjectInput)
    .use(requireAuth)
    .use(requirePermission('projects:create'))
    .handler(({ input, ctx }) => projects.create(input, ctx.user.id))

  const update = procedure('projects:update')
    .input(updateProjectInput)
    .use(requireAuth)
    .use(requirePermission('projects:update'))
    .handler(({ input }) => projects.update(input))

  const remove = procedure('projects:delete')
    .input(projectIdInput)
    .use(requireAuth)
    .use(requirePermission('projects:delete'))
    .handler(({ input }) => projects.delete(input.id))

  return [list, get, create, update, remove]
}

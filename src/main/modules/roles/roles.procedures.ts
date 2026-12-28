import {
  createRoleInput,
  listRolesQuery,
  roleIdInput,
  updateRoleInput
} from '@shared/contracts/roles.contract'

import { type AuthDependencies, createAuthGuards } from '../../auth/auth.guard'
import type { Procedure } from '../../platform/procedure'
import type { RolesService } from './roles.service'

export function rolesProcedures(dependencies: AuthDependencies, roles: RolesService): Procedure[] {
  const { seededAdminProcedure } = createAuthGuards(dependencies)

  const list = seededAdminProcedure('roles:list')
    .input(listRolesQuery)
    .handler(({ input }) => roles.list(input))

  const get = seededAdminProcedure('roles:get')
    .input(roleIdInput)
    .handler(({ input }) => roles.get(input.id))

  const create = seededAdminProcedure('roles:create')
    .input(createRoleInput)
    .handler(({ input }) => roles.create(input))

  const update = seededAdminProcedure('roles:update')
    .input(updateRoleInput)
    .handler(({ input }) => roles.update(input))

  const remove = seededAdminProcedure('roles:delete')
    .input(roleIdInput)
    .handler(({ input }) => roles.delete(input.id))

  return [list, get, create, update, remove]
}

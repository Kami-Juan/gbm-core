import {
  createUserInput,
  listUsersQuery,
  resetPasswordInput,
  updateUserInput,
  userIdInput
} from '@shared/contracts/users.contract'

import { type AuthDependencies, createAuthGuards } from '../../auth/auth.guard'
import type { Procedure } from '../../platform/procedure'
import type { UsersService } from './users.service'

export function usersProcedures(dependencies: AuthDependencies, users: UsersService): Procedure[] {
  const { seededAdminProcedure } = createAuthGuards(dependencies)

  const get = seededAdminProcedure('users:get')
    .input(userIdInput)
    .handler(({ input }) => users.get(input.id))

  const create = seededAdminProcedure('users:create')
    .input(createUserInput)
    .handler(({ input, ctx }) => users.create(input, ctx.token))

  const list = seededAdminProcedure('users:list')
    .input(listUsersQuery)
    .handler(({ input }) => users.list(input))

  const update = seededAdminProcedure('users:update')
    .input(updateUserInput)
    .handler(({ input, ctx }) => users.update(input, ctx.token))

  const deactivate = seededAdminProcedure('users:deactivate')
    .input(userIdInput)
    .handler(({ input, ctx }) => users.deactivate(input.id, ctx.token))

  const reactivate = seededAdminProcedure('users:reactivate')
    .input(userIdInput)
    .handler(({ input, ctx }) => users.reactivate(input.id, ctx.token))

  const resetPassword = seededAdminProcedure('users:reset-password')
    .input(resetPasswordInput)
    .handler(({ input, ctx }) => users.resetPassword(input, ctx.token))

  return [list, get, create, update, deactivate, reactivate, resetPassword]
}

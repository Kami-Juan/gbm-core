import {
  createUserInput,
  listUsersQuery,
  resetPasswordInput,
  updateUserInput,
  userIdInput
} from '@shared/contracts/users.contract'

import { type AuthDependencies, createAuthGuards, requireSeededAdmin } from '../../auth/auth.guard'
import { type Procedure, procedure } from '../../platform/procedure'
import type { UsersService } from './users.service'

export function usersProcedures(dependencies: AuthDependencies, users: UsersService): Procedure[] {
  const { requireAuth } = createAuthGuards(dependencies)

  const get = procedure('users:get')
    .input(userIdInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input }) => users.get(input.id))

  const create = procedure('users:create')
    .input(createUserInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input, ctx }) => users.create(input, ctx.token))

  const list = procedure('users:list')
    .input(listUsersQuery)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input }) => users.list(input))

  const update = procedure('users:update')
    .input(updateUserInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input, ctx }) => users.update(input, ctx.token))

  const deactivate = procedure('users:deactivate')
    .input(userIdInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input, ctx }) => users.deactivate(input.id, ctx.token))

  const reactivate = procedure('users:reactivate')
    .input(userIdInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input, ctx }) => users.reactivate(input.id, ctx.token))

  const resetPassword = procedure('users:reset-password')
    .input(resetPasswordInput)
    .use(requireAuth)
    .use(requireSeededAdmin)
    .handler(({ input, ctx }) => users.resetPassword(input, ctx.token))

  return [list, get, create, update, deactivate, reactivate, resetPassword]
}

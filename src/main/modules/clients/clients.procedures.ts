import {
  clientIdInput,
  createClientInput,
  listClientsQuery,
  updateClientInput
} from '@shared/contracts/clients.contract'

import { type AuthDependencies, createAuthGuards, requirePermission } from '../../auth/auth.guard'
import { type Procedure, procedure } from '../../platform/procedure'
import type { ClientsService } from './clients.service'

export function clientsProcedures(
  dependencies: AuthDependencies,
  clients: ClientsService
): Procedure[] {
  const { requireAuth } = createAuthGuards(dependencies)

  const list = procedure('clients:list')
    .input(listClientsQuery)
    .use(requireAuth)
    .use(requirePermission('clients:read'))
    .handler(({ input }) => clients.list(input))

  const get = procedure('clients:get')
    .input(clientIdInput)
    .use(requireAuth)
    .use(requirePermission('clients:read'))
    .handler(({ input }) => clients.get(input.id))

  const create = procedure('clients:create')
    .input(createClientInput)
    .use(requireAuth)
    .use(requirePermission('clients:create'))
    .handler(({ input }) => clients.create(input))

  const update = procedure('clients:update')
    .input(updateClientInput)
    .use(requireAuth)
    .use(requirePermission('clients:update'))
    .handler(({ input }) => clients.update(input))

  const remove = procedure('clients:delete')
    .input(clientIdInput)
    .use(requireAuth)
    .use(requirePermission('clients:delete'))
    .handler(({ input }) => clients.delete(input.id))

  return [list, get, create, update, remove]
}

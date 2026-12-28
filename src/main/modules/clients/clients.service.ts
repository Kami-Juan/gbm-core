// Client rules (design §9.4).
import type {
  ClientDetail,
  ClientSummary,
  CreateClientInput,
  ListClientsQuery,
  UpdateClientInput
} from '@shared/contracts/clients.contract'
import type { Paginated } from '@shared/contracts/common.contract'

import type { DbClient } from '../../db/client'
import { AppError } from '../../platform/errors'
import { withTransaction } from '../../platform/transaction'
import { findClientDetail, hasUnarchivedProjects, listClients } from './clients.queries'
import type { ClientsRepository } from './clients.repository'

export type ClientsService = ReturnType<typeof createClientsService>

export function createClientsService({
  db,
  clients
}: {
  db: DbClient
  clients: ClientsRepository
}) {
  async function get(id: string, tx: DbClient = db): Promise<ClientDetail> {
    const found = await findClientDetail(tx, id)

    if (!found) {
      throw clientNotFound()
    }

    return found
  }

  async function claimName(name: string, tx: DbClient, ownId?: string): Promise<void> {
    await clients.lockName(name, tx)

    if (await clients.isNameInUse(name, ownId, tx)) {
      throw new AppError('conflict', 'Ya existe un cliente con ese nombre.', {
        reason: 'duplicate_client_name'
      })
    }
  }

  async function lockExisting(id: string, tx: DbClient): Promise<void> {
    if (!(await clients.lockClient(id, tx))) {
      throw clientNotFound()
    }
  }

  return {
    get,

    list(query: ListClientsQuery): Promise<Paginated<ClientSummary>> {
      return listClients(db, query)
    },

    update({ id, ...changes }: UpdateClientInput): Promise<ClientDetail> {
      return withTransaction(db, async (tx) => {
        await lockExisting(id, tx)

        if (changes.name !== undefined) {
          await claimName(changes.name, tx, id)
        }

        await clients.update(id, changes, tx)

        return get(id, tx)
      })
    },

    // Deleting a Client means archiving it.
    delete(id: string): Promise<void> {
      return withTransaction(db, async (tx) => {
        // The row lock keeps new Projects out until the transaction ends.
        await lockExisting(id, tx)

        if (await hasUnarchivedProjects(tx, id)) {
          throw new AppError(
            'conflict',
            'El cliente tiene proyectos. Archívalos antes de archivar el cliente.',
            { reason: 'client_has_projects' }
          )
        }

        await clients.archive(id, tx)
      })
    },

    create(input: CreateClientInput): Promise<ClientDetail> {
      return withTransaction(db, async (tx) => {
        await claimName(input.name, tx)

        return get(await clients.insert(input, tx), tx)
      })
    }
  }
}

function clientNotFound(): AppError {
  return new AppError('not_found', 'El cliente no existe.')
}

// Role rules (design §6.5).
import type { Paginated } from '@shared/contracts/common.contract'
import type {
  CreateRoleInput,
  ListRolesQuery,
  RoleDetail,
  RoleSummary,
  UpdateRoleInput
} from '@shared/contracts/roles.contract'

import type { DbClient } from '../../db/client'
import { ADMIN_ROLE } from '../../db/seed/seed.data'
import { AppError } from '../../platform/errors'
import { withTransaction } from '../../platform/transaction'
import { countUsers, findRoleDetail, listRoles } from './roles.queries'
import type { RolesRepository } from './roles.repository'

export type RolesService = ReturnType<typeof createRolesService>

export function createRolesService({ db, roles }: { db: DbClient; roles: RolesRepository }) {
  async function get(id: string, tx: DbClient = db): Promise<RoleDetail> {
    const found = await findRoleDetail(tx, id)

    if (!found) {
      throw roleNotFound()
    }

    return found
  }

  // Free means: not the Admin Role's, and no other Role's in any case.
  async function claimName(name: string, tx: DbClient, ownId?: string): Promise<void> {
    if (name.toLowerCase() === ADMIN_ROLE.name.toLowerCase()) {
      throw new AppError('conflict', 'Ese nombre de rol no está disponible.', {
        reason: 'role_name_reserved'
      })
    }

    await roles.lockName(name, tx)

    if (await roles.isNameInUse(name, ownId, tx)) {
      throw new AppError('conflict', 'Ya existe un rol con ese nombre.', {
        reason: 'duplicate_role_name'
      })
    }
  }

  // The Admin Role is visible but never changes.
  async function lockEditableRole(id: string, tx: DbClient): Promise<void> {
    const found = await roles.lockRole(id, tx)

    if (!found) {
      throw roleNotFound()
    }

    if (found.isSystem) {
      throw new AppError('forbidden', 'El rol de sistema no se puede modificar.', {
        reason: 'system_role_protected'
      })
    }
  }

  return {
    get,

    list(query: ListRolesQuery): Promise<Paginated<RoleSummary>> {
      return listRoles(db, query)
    },

    update({ id, name, description, permissions }: UpdateRoleInput): Promise<RoleDetail> {
      return withTransaction(db, async (tx) => {
        await lockEditableRole(id, tx)

        if (name !== undefined) {
          await claimName(name, tx, id)
        }

        await roles.update(id, { name, description }, tx)

        if (permissions !== undefined) {
          await roles.setPermissions(id, permissions, tx)
        }

        return get(id, tx)
      })
    },

    delete(id: string): Promise<void> {
      return withTransaction(db, async (tx) => {
        await lockEditableRole(id, tx)
        const userCount = (await countUsers(tx, [id])).get(id) ?? 0

        if (userCount > 0) {
          throw new AppError(
            'conflict',
            `No se puede borrar el rol: tiene ${userCount} usuario(s) asignado(s).`,
            { reason: 'role_in_use', details: { userCount } }
          )
        }

        await roles.delete(id, tx)
      })
    },

    create({ name, description = null, permissions }: CreateRoleInput): Promise<RoleDetail> {
      return withTransaction(db, async (tx) => {
        await claimName(name, tx)
        const id = await roles.insert({ name, description }, tx)
        await roles.setPermissions(id, permissions, tx)

        return get(id, tx)
      })
    }
  }
}

function roleNotFound(): AppError {
  return new AppError('not_found', 'El rol no existe.')
}

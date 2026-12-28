// User rules. Every write goes through better-auth as the signed-in Seeded Admin.
import type { Paginated } from '@shared/contracts/common.contract'
import type {
  CreateUserInput,
  ListUsersQuery,
  ResetPasswordInput,
  UpdateUserInput,
  UserDetail,
  UserSummary
} from '@shared/contracts/users.contract'
import { RESERVED_USERNAMES } from '@shared/username'

import type { AuthFactory } from '../../auth/auth'
import { authHeaders, isSeededAdmin, lockUserForRevocation } from '../../auth/auth.helpers'
import type { DbClient } from '../../db/client'
import { AppError } from '../../platform/errors'
import { withTransaction } from '../../platform/transaction'
import { findRole, findUserDetail, listUsers, shareLockRole } from './users.queries'
import type { UsersRepository } from './users.repository'

type UsersDependencies = {
  db: DbClient
  authFor: AuthFactory
  users: UsersRepository
}

export type UsersService = ReturnType<typeof createUsersService>

export function createUsersService({ db, authFor, users }: UsersDependencies) {
  async function get(id: string, tx: DbClient = db): Promise<UserDetail> {
    const found = await findUserDetail(tx, id)

    if (!found) {
      throw userNotFound()
    }

    return found
  }

  // Free means: not reserved, not anyone's now, and never anyone's before.
  async function claimUsername(username: string, tx: DbClient): Promise<void> {
    if (RESERVED_USERNAMES.includes(username)) {
      throw reservedUsername()
    }

    await users.lockUsername(username, tx)

    if (await users.isUsernameInUse(username, tx)) {
      throw new AppError('conflict', 'Ese nombre de usuario ya está en uso.', {
        reason: 'duplicate_username'
      })
    }

    if (await users.wasUsernameEverUsed(username, tx)) {
      throw reservedUsername()
    }
  }

  async function assertAssignableRole(roleId: string, tx: DbClient): Promise<void> {
    const found = await shareLockRole(tx, roleId)

    if (!found || found.isSystem) {
      const message = 'Elige un rol válido.'

      throw new AppError('validation_error', message, {
        details: { fields: { roleId: [message] } }
      })
    }
  }

  async function existingUser(id: string, tx: DbClient = db) {
    const found = await users.findUser(id, tx)
    // Every User has a Role (foreign key), so no Role means no User.
    const assigned = found && (await findRole(tx, found.roleId))

    if (!found || !assigned) {
      throw userNotFound()
    }

    return { ...found, isSeededAdmin: isSeededAdmin(found.authRole, assigned) }
  }

  // The Seeded Admin is the only caller, so this also stops it acting on itself.
  async function assertNotSeededAdmin(id: string, tx: DbClient = db): Promise<void> {
    if ((await existingUser(id, tx)).isSeededAdmin) {
      throw seededAdminProtected()
    }
  }

  return {
    get,

    list(query: ListUsersQuery): Promise<Paginated<UserSummary>> {
      return listUsers(db, query)
    },

    update(input: UpdateUserInput, token: string): Promise<UserDetail> {
      const { id, name, username, roleId } = input

      return withTransaction(db, async (tx) => {
        const current = await existingUser(id, tx)
        const data: { name?: string; username?: string; roleId?: string } = {}

        if (name !== undefined && name !== current.name) {
          data.name = name
        }

        if (roleId !== undefined && roleId !== current.roleId) {
          if (current.isSeededAdmin) {
            throw seededAdminProtected()
          }

          await assertAssignableRole(roleId, tx)
          data.roleId = roleId
        }

        // Only a real change: better-auth rejects a User's own username as taken.
        if (username !== undefined && username !== current.username) {
          await claimUsername(username, tx)
          data.username = username
        }

        if (Object.keys(data).length > 0) {
          await authFor(tx).api.adminUpdateUser({
            headers: authHeaders(token),
            body: { userId: id, data }
          })
        }

        if (data.username) {
          await users.recordUsername(id, data.username, tx)
        }

        return get(id, tx)
      })
    },

    resetPassword({ id, newPassword }: ResetPasswordInput, token: string): Promise<void> {
      return withTransaction(db, async (tx) => {
        await lockUserForRevocation(tx, id)
        await assertNotSeededAdmin(id, tx)

        const { api } = authFor(tx)
        const headers = authHeaders(token)
        // None of these does the others' part (docs/agents/better-auth.md).
        await api.setUserPassword({ headers, body: { userId: id, newPassword } })
        await api.revokeUserSessions({ headers, body: { userId: id } })
        await api.adminUpdateUser({
          headers,
          body: { userId: id, data: { mustChangePassword: true } }
        })
      })
    },

    // Banning deletes the User's sessions too.
    deactivate(id: string, token: string): Promise<void> {
      return withTransaction(db, async (tx) => {
        await lockUserForRevocation(tx, id)
        await assertNotSeededAdmin(id, tx)
        await authFor(tx).api.banUser({
          headers: authHeaders(token),
          body: { userId: id, banReason: 'Deactivated by admin' }
        })
      })
    },

    async reactivate(id: string, token: string): Promise<void> {
      await existingUser(id)
      await authFor(db).api.unbanUser({ headers: authHeaders(token), body: { userId: id } })
    },

    create(input: CreateUserInput, token: string): Promise<UserDetail> {
      const { username, name, password, roleId } = input

      return withTransaction(db, async (tx) => {
        await claimUsername(username, tx)
        await assertAssignableRole(roleId, tx)

        const { user } = await authFor(tx).api.createUser({
          headers: authHeaders(token),
          body: {
            // Hidden, only because better-auth requires a unique email.
            email: `${username}@gbm.com`,
            name,
            password,
            role: 'user',
            data: { username, roleId, mustChangePassword: true }
          }
        })
        await users.recordUsername(user.id, username, tx)

        return get(user.id, tx)
      })
    }
  }
}

function userNotFound(): AppError {
  return new AppError('not_found', 'El usuario no existe.')
}

function seededAdminProtected(): AppError {
  return new AppError('forbidden', 'El administrador principal no admite esta operación.', {
    reason: 'seeded_admin_protected'
  })
}

function reservedUsername(): AppError {
  return new AppError('conflict', 'Ese nombre de usuario no está disponible.', {
    reason: 'username_reserved'
  })
}

// Writes and lookups on the tables the module owns. better-auth writes `user` itself.
import { eq, sql } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { user, usernameHistory } from '../../db/schema'
import { createId } from '../../platform/ids'

export type UsersRepository = ReturnType<typeof createUsersRepository>

export function createUsersRepository(db: DbClient) {
  return {
    async findAccount(id: string, tx: DbClient = db) {
      const [found] = await tx
        .select({
          username: user.username,
          name: user.name,
          authRole: user.role,
          roleId: user.roleId
        })
        .from(user)
        .where(eq(user.id, id))

      return found
    },

    // Held until the transaction ends, so two requests cannot both find it free.
    async lockUsername(username: string, tx: DbClient): Promise<void> {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${username}))`)
    },

    async isUsernameInUse(username: string, tx: DbClient = db): Promise<boolean> {
      const found = await tx.select({ id: user.id }).from(user).where(eq(user.username, username))

      return found.length > 0
    },

    async wasUsernameEverUsed(username: string, tx: DbClient = db): Promise<boolean> {
      const found = await tx
        .select({ id: usernameHistory.id })
        .from(usernameHistory)
        .where(eq(sql`lower(${usernameHistory.username})`, username))

      return found.length > 0
    },

    async recordUsername(userId: string, username: string, tx: DbClient = db): Promise<void> {
      await tx.insert(usernameHistory).values({ id: createId(), userId, username })
    }
  }
}

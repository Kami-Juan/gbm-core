// Writes and lookups on the table the module owns.
import type { CreateClientInput, UpdateClientInput } from '@shared/contracts/clients.contract'
import { and, eq, isNull, ne, sql } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { client } from '../../db/schema'
import { createId } from '../../platform/ids'

export type ClientsRepository = ReturnType<typeof createClientsRepository>

export function createClientsRepository(db: DbClient) {
  return {
    // Held until the transaction ends, so two requests cannot both find it free.
    async lockName(name: string, tx: DbClient): Promise<void> {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('client:' || lower(${name})))`)
    },

    // Archived Clients give their names back.
    async isNameInUse(name: string, exceptId?: string, tx: DbClient = db): Promise<boolean> {
      const found = await tx
        .select({ id: client.id })
        .from(client)
        .where(
          and(
            eq(sql`lower(${client.name})`, sql`lower(${name})`),
            isNull(client.deletedAt),
            exceptId === undefined ? undefined : ne(client.id, exceptId)
          )
        )

      return found.length > 0
    },

    // Holds the row until the transaction ends. False when missing or archived.
    async lockClient(id: string, tx: DbClient): Promise<boolean> {
      const found = await tx
        .select({ id: client.id })
        .from(client)
        .where(and(eq(client.id, id), isNull(client.deletedAt)))
        .for('update')

      return found.length > 0
    },

    async update(
      id: string,
      values: Omit<UpdateClientInput, 'id'>,
      tx: DbClient = db
    ): Promise<void> {
      await tx.update(client).set(values).where(eq(client.id, id))
    },

    async archive(id: string, tx: DbClient = db): Promise<void> {
      await tx.update(client).set({ deletedAt: new Date() }).where(eq(client.id, id))
    },

    async insert(values: CreateClientInput, tx: DbClient = db): Promise<string> {
      const id = createId()
      await tx.insert(client).values({ id, ...values })

      return id
    }
  }
}

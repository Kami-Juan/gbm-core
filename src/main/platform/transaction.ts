import type { DbClient } from '../db/client'

// Multi-table writes run in here; whatever receives `tx` joins the transaction.
export function withTransaction<T>(db: DbClient, work: (tx: DbClient) => Promise<T>): Promise<T> {
  return db.transaction(work)
}

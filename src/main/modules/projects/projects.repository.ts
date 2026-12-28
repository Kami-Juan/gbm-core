// Writes and lookups on the table the module owns.
import type { NewProject, UpdateProjectInput } from '@shared/contracts/projects.contract'
import { and, eq, isNull } from 'drizzle-orm'

import type { DbClient } from '../../db/client'
import { project } from '../../db/schema'
import { createId } from '../../platform/ids'

export type ProjectsRepository = ReturnType<typeof createProjectsRepository>

export function createProjectsRepository(db: DbClient) {
  return {
    // Holds the row until the transaction ends. Undefined when missing or archived.
    async lockProject(id: string, tx: DbClient) {
      const [found] = await tx
        .select({
          status: project.status,
          startDate: project.startDate,
          endDate: project.endDate
        })
        .from(project)
        .where(and(eq(project.id, id), isNull(project.deletedAt)))
        .for('update')

      return found
    },

    async insert(values: NewProject & { createdBy: string }, tx: DbClient = db): Promise<string> {
      const id = createId()
      await tx.insert(project).values({ id, ...values })

      return id
    },

    async update(
      id: string,
      values: Omit<UpdateProjectInput, 'id'>,
      tx: DbClient = db
    ): Promise<void> {
      await tx.update(project).set(values).where(eq(project.id, id))
    },

    async archive(id: string, tx: DbClient = db): Promise<void> {
      await tx.update(project).set({ deletedAt: new Date() }).where(eq(project.id, id))
    }
  }
}

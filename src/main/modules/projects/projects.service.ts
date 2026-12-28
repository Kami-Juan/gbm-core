// Project rules (design §9.5).
import type { Paginated } from '@shared/contracts/common.contract'
import type {
  ListProjectsQuery,
  NewProject,
  ProjectDetail,
  ProjectStatus,
  ProjectSummary,
  UpdateProjectInput
} from '@shared/contracts/projects.contract'

import type { DbClient } from '../../db/client'
import { AppError } from '../../platform/errors'
import { withTransaction } from '../../platform/transaction'
import { findProjectDetail, listProjects, shareLockClient } from './projects.queries'
import type { ProjectsRepository } from './projects.repository'

// `completed` and `cancelled` are final.
const NEXT_STATUSES: Record<ProjectStatus, readonly ProjectStatus[]> = {
  draft: ['active', 'cancelled'],
  active: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  completed: [],
  cancelled: []
}

const STATUS_NAMES: Record<ProjectStatus, string> = {
  draft: 'borrador',
  active: 'activo',
  on_hold: 'en pausa',
  completed: 'completado',
  cancelled: 'cancelado'
}

export type ProjectsService = ReturnType<typeof createProjectsService>

export function createProjectsService({
  db,
  projects
}: {
  db: DbClient
  projects: ProjectsRepository
}) {
  async function get(id: string, tx: DbClient = db): Promise<ProjectDetail> {
    const found = await findProjectDetail(tx, id)

    if (!found) {
      throw projectNotFound()
    }

    return found
  }

  async function assertOpenClient(clientId: string, tx: DbClient): Promise<void> {
    if (!(await shareLockClient(tx, clientId))) {
      throw invalidField('clientId', 'Elige un cliente válido.')
    }
  }

  async function lockExisting(id: string, tx: DbClient) {
    const found = await projects.lockProject(id, tx)

    if (!found) {
      throw projectNotFound()
    }

    return found
  }

  return {
    get,

    list(query: ListProjectsQuery): Promise<Paginated<ProjectSummary>> {
      return listProjects(db, query)
    },

    // Deleting a Project means archiving it.
    delete(id: string): Promise<void> {
      return withTransaction(db, async (tx) => {
        await lockExisting(id, tx)
        await projects.archive(id, tx)
      })
    },

    create(input: NewProject, createdBy: string): Promise<ProjectDetail> {
      return withTransaction(db, async (tx) => {
        await assertOpenClient(input.clientId, tx)
        assertDatesInOrder(input)

        return get(await projects.insert({ ...input, createdBy }, tx), tx)
      })
    },

    update({ id, status, ...changes }: UpdateProjectInput): Promise<ProjectDetail> {
      return withTransaction(db, async (tx) => {
        const current = await lockExisting(id, tx)
        // The same status again is no change at all.
        const nextStatus = status === current.status ? undefined : status

        if (nextStatus !== undefined) {
          assertTransition(current.status, nextStatus)
        }

        if (changes.clientId !== undefined) {
          await assertOpenClient(changes.clientId, tx)
        }

        assertDatesInOrder({
          startDate: changes.startDate === undefined ? current.startDate : changes.startDate,
          endDate: changes.endDate === undefined ? current.endDate : changes.endDate
        })

        const values = { ...changes, status: nextStatus }

        if (Object.values(values).some((value) => value !== undefined)) {
          await projects.update(id, values, tx)
        }

        return get(id, tx)
      })
    }
  }
}

function projectNotFound(): AppError {
  return new AppError('not_found', 'El proyecto no existe.')
}

function assertTransition(from: ProjectStatus, to: ProjectStatus): void {
  if (!NEXT_STATUSES[from].includes(to)) {
    throw new AppError(
      'conflict',
      `Un proyecto ${STATUS_NAMES[from]} no puede pasar a ${STATUS_NAMES[to]}.`,
      { reason: 'invalid_status_transition' }
    )
  }
}

// Both are `YYYY-MM-DD`, so text order is date order.
function assertDatesInOrder({
  startDate,
  endDate
}: {
  startDate?: string | null
  endDate?: string | null
}): void {
  if (startDate && endDate && endDate < startDate) {
    throw invalidField('endDate', 'La fecha de fin no puede ser anterior a la de inicio.')
  }
}

function invalidField(field: string, message: string): AppError {
  return new AppError('validation_error', message, { details: { fields: { [field]: [message] } } })
}

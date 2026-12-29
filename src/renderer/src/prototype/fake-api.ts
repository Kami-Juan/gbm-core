// PROTOTYPE (#26): in-memory stand-in for `window.api`, which contextBridge makes
// read-only. Validates with the real contracts and copies the service rules. Reads only:
// writes are prototyped in #28. Throwaway.
import type { PreloadApi } from '@shared/api'
import { listClientsQuery } from '@shared/contracts/clients.contract'
import type { Envelope, Paginated } from '@shared/contracts/common.contract'
import {
  type ListProjectsInput,
  listProjectsQuery,
  PROJECT_STATUSES,
  projectIdInput,
  type ProjectStatus,
  type ProjectSummary
} from '@shared/contracts/projects.contract'
import type { ErrorCode } from '@shared/errors'
import type { Permission } from '@shared/permissions'
import { z } from 'zod'

import { FAKE_CLIENTS, FAKE_PROJECTS, type PersonaId, PERSONAS } from './fake-data'

export const SCENARIOS = {
  normal: 'Normal',
  loading: 'Cargando',
  empty: 'Lista vacía',
  'no-results': 'Sin resultados',
  error: 'Error interno',
  forbidden: 'Sin permiso (forbidden)',
  'detail-loading': 'Detalle cargando',
  'detail-error': 'Detalle con error',
  'not-found': 'Detalle no disponible'
} as const

export type ScenarioId = keyof typeof SCENARIOS

// Copied from projects.service.ts.
export const NEXT_STATUSES: Record<ProjectStatus, readonly ProjectStatus[]> = {
  draft: ['active', 'cancelled'],
  active: ['on_hold', 'completed', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  completed: [],
  cancelled: []
}

// `address` in the summary is an accepted backend change the contract does not have yet.
type ProtoProjectSummary = ProjectSummary & { address: string }

export type ProtoApi = {
  auth: Pick<PreloadApi['auth'], 'getSession'>
  clients: Pick<PreloadApi['clients'], 'list'>
  projects: {
    list: (input: ListProjectsInput) => Promise<Envelope<Paginated<ProtoProjectSummary>>>
    get: PreloadApi['projects']['get']
  }
}

const LATENCY_MS = 220

const collator = new Intl.Collator('und')

function fail(code: ErrorCode, message: string, details?: unknown): Envelope<never> {
  return {
    ok: false,
    error: {
      code,
      message,
      details,
      requestId: code === 'internal_error' ? '019b7f2a-4c1e-7d3a-9a51-6f0e2b8c4d17' : undefined
    }
  }
}

function later<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), LATENCY_MS))
}

function paginate<T>(items: T[], page: number, pageSize: number): Paginated<T> {
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: items.length,
    totalPages: Math.ceil(items.length / pageSize)
  }
}

function matches(search: string | undefined, ...values: (string | null)[]): boolean {
  if (!search) {
    return true
  }

  const needle = search.toLowerCase()

  return values.some((value) => value?.toLowerCase().includes(needle))
}

export function createFakeApi(personaId: PersonaId, scenario: ScenarioId): ProtoApi {
  const user = PERSONAS[personaId].user
  // `forbidden` plays a Role that lost its Permissions while the app was open.
  let revoked = false

  const projects = scenario === 'empty' ? [] : FAKE_PROJECTS

  function call<TInput, TData>(
    permission: Permission,
    schema: z.ZodType<TInput>,
    rawInput: unknown,
    handle: (input: TInput) => Envelope<TData>,
    { detail = false } = {}
  ): Promise<Envelope<TData>> {
    const parsed = schema.safeParse(rawInput)

    if (!parsed.success) {
      return later(
        fail('validation_error', 'Los datos enviados no son válidos.', {
          fields: z.flattenError(parsed.error).fieldErrors
        })
      )
    }

    if (scenario === 'forbidden') {
      revoked = true
    }

    if (revoked || !user.permissions.includes(permission)) {
      return later(fail('forbidden', 'No tienes permiso para esta operación.'))
    }

    if (scenario === 'loading' || (detail && scenario === 'detail-loading')) {
      return new Promise(() => {})
    }

    if (scenario === 'error' || (detail && scenario === 'detail-error')) {
      return later(fail('internal_error', 'Ocurrió un error inesperado.'))
    }

    return later(handle(parsed.data))
  }

  return {
    auth: {
      getSession: () =>
        Promise.resolve({
          ok: true,
          data: revoked ? { ...user, permissions: [], isAdmin: false } : user
        })
    },
    clients: {
      list: (input) =>
        call('clients:read', listClientsQuery, input, (query) => {
          // The fake Clients have no contact data, so only the name is searched and sorted.
          const found = FAKE_CLIENTS.filter((client) => matches(query.search, client.name)).sort(
            (a, b) =>
              (query.sortDirection === 'asc' ? 1 : -1) *
              (query.sortBy === 'createdAt'
                ? a.createdAt.localeCompare(b.createdAt)
                : collator.compare(a.name, b.name))
          )

          return { ok: true, data: paginate(found, query.page, query.pageSize) }
        })
    },
    projects: {
      list: (input) =>
        call('projects:read', listProjectsQuery, input, (query) => {
          const found = projects.filter(
            (project) =>
              matches(query.search, project.name, project.address, project.description) &&
              (query.clientId === undefined || project.client.id === query.clientId) &&
              (query.status === undefined || project.status === query.status)
          )
          const direction = query.sortDirection === 'asc' ? 1 : -1

          found.sort((a, b) => {
            const bySort = {
              name: () => collator.compare(a.name, b.name),
              status: () => PROJECT_STATUSES.indexOf(a.status) - PROJECT_STATUSES.indexOf(b.status),
              // PostgreSQL puts nulls last ascending, first descending.
              startDate: () => (a.startDate ?? '9999').localeCompare(b.startDate ?? '9999'),
              createdAt: () => a.createdAt.localeCompare(b.createdAt)
            }[query.sortBy]()

            return direction * (bySort || a.id.localeCompare(b.id))
          })

          const page = paginate(found, query.page, query.pageSize)

          return {
            ok: true,
            data: {
              ...page,
              items: page.items.map(
                ({ description: _d, createdBy: _c, updatedAt: _u, ...summary }) => summary
              )
            }
          }
        }),
      get: (input) =>
        call(
          'projects:read',
          projectIdInput,
          input,
          ({ id }) => {
            const found =
              scenario === 'not-found' ? undefined : projects.find((project) => project.id === id)

            return found ? { ok: true, data: found } : fail('not_found', 'El proyecto no existe.')
          },
          { detail: true }
        )
    }
  }
}

// PROTOTYPE (#26, #27): in-memory stand-in for `window.api`, which contextBridge makes
// read-only. Validates with the real contracts and copies the service rules. Session rules
// come from auth.procedures.ts and auth.guard.ts; Project writes are prototyped in #28.
// Throwaway.
import type { PreloadApi } from '@shared/api'
import { changePasswordInput, type SessionUser, signInInput } from '@shared/contracts/auth.contract'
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

import {
  DEACTIVATED_USERNAME,
  DEMO_PASSWORD,
  FAKE_CLIENTS,
  FAKE_PROJECTS,
  type PersonaId,
  PERSONAS
} from './fake-data'

export const SCENARIOS = {
  normal: 'Normal',
  'signed-out': 'Sin sesión',
  'wrong-credentials': 'Credenciales inválidas',
  'pending-password': 'Cambio de contraseña pendiente',
  'session-ended': 'Sesión terminada',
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

// These start at the sign-in screen; the rest start signed in as the persona.
const STARTS_SIGNED_OUT: readonly ScenarioId[] = [
  'signed-out',
  'wrong-credentials',
  'pending-password'
]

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
  auth: PreloadApi['auth']
  // What the prototype bar can do to the fake main process.
  proto: { endSession: () => void }
  clients: Pick<PreloadApi['clients'], 'list'>
  projects: {
    list: (input: ListProjectsInput) => Promise<Envelope<Paginated<ProtoProjectSummary>>>
    get: PreloadApi['projects']['get']
  }
}

const LATENCY_MS = 220

const collator = new Intl.Collator('und')

function fail(
  code: ErrorCode,
  message: string,
  { details, reason }: { details?: unknown; reason?: string } = {}
): Envelope<never> {
  return {
    ok: false,
    error: {
      code,
      reason,
      message,
      details,
      requestId: code === 'internal_error' ? '019b7f2a-4c1e-7d3a-9a51-6f0e2b8c4d17' : undefined
    }
  }
}

function invalidField(field: string, message: string): Envelope<never> {
  return fail('validation_error', message, { details: { fields: { [field]: [message] } } })
}

function invalidInput(error: z.ZodError): Envelope<never> {
  return fail('validation_error', 'Los datos enviados no son válidos.', {
    details: { fields: z.flattenError(error).fieldErrors }
  })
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

type Account = {
  user: SessionUser
  password: string
  active: boolean
}

export function createFakeApi(personaId: PersonaId, scenario: ScenarioId): ProtoApi {
  // `forbidden` plays a Role that lost its Permissions while the app was open.
  let revoked = false
  // `session-ended` plays a session that dies before the first data call, once.
  let expiryPending = scenario === 'session-ended'

  const projects = scenario === 'empty' ? [] : FAKE_PROJECTS

  const accounts = new Map<string, Account>(
    [
      ...Object.values(PERSONAS).map(({ user }) => ({ user, active: true })),
      {
        user: { ...PERSONAS.lectura.user, id: 'u-baja', username: DEACTIVATED_USERNAME },
        active: false
      }
    ].map(({ user, active }) => [user.username, { user, active, password: DEMO_PASSWORD }])
  )
  const persona = accounts.get(PERSONAS[personaId].user.username) as Account

  // The pending change is a property of the persona's account, as after a Password Reset.
  if (scenario === 'pending-password') {
    persona.user = { ...persona.user, mustChangePassword: true }
  }

  // The token lives in the main process; here only who it belongs to.
  let signedIn: Account | null = STARTS_SIGNED_OUT.includes(scenario) ? null : persona

  function currentUser(): SessionUser | null {
    if (!signedIn) {
      return null
    }

    // The renderer re-reads Permissions on each session load.
    return revoked ? { ...signedIn.user, permissions: [], isAdmin: false } : signedIn.user
  }

  function call<TInput, TData>(
    permission: Permission,
    schema: z.ZodType<TInput>,
    rawInput: unknown,
    handle: (input: TInput) => Envelope<TData>,
    { detail = false } = {}
  ): Promise<Envelope<TData>> {
    const parsed = schema.safeParse(rawInput)

    if (!parsed.success) {
      return later(invalidInput(parsed.error))
    }

    // auth.guard.ts: no session, then a pending password change, then Permissions.
    if (expiryPending) {
      expiryPending = false
      signedIn = null
    }

    if (!signedIn) {
      return later(fail('unauthorized', 'Inicia sesión para continuar.'))
    }

    if (signedIn.user.mustChangePassword) {
      return later(
        fail('forbidden', 'Debes cambiar tu contraseña para continuar.', {
          reason: 'password_change_required'
        })
      )
    }

    if (scenario === 'forbidden') {
      revoked = true
    }

    if (revoked || !signedIn.user.permissions.includes(permission)) {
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
    proto: {
      endSession: () => {
        signedIn = null
      }
    },
    auth: {
      signIn: (input) => {
        const parsed = signInInput.safeParse(input)

        if (!parsed.success) {
          return later(invalidInput(parsed.error))
        }

        if (scenario === 'error') {
          return later(fail('internal_error', 'Ocurrió un error inesperado.'))
        }

        // Unknown user, wrong password or deactivated User: the caller cannot tell which.
        const account =
          scenario === 'wrong-credentials'
            ? undefined
            : accounts.get(parsed.data.username.toLowerCase())

        if (!account?.active || account.password !== parsed.data.password) {
          return later(
            fail('unauthorized', 'Usuario o contraseña incorrectos.', {
              reason: 'invalid_credentials'
            })
          )
        }

        signedIn = account

        return later({ ok: true, data: account.user })
      },
      // Like the real one, it never fails: a dead session is just no session.
      getSession: () => Promise.resolve({ ok: true, data: currentUser() }),
      signOut: () => {
        if (!signedIn) {
          return later(fail('unauthorized', 'Inicia sesión para continuar.'))
        }

        signedIn = null

        return later({ ok: true, data: undefined })
      },
      changePassword: (input) => {
        const parsed = changePasswordInput.safeParse(input)

        if (!parsed.success) {
          return later(invalidInput(parsed.error))
        }

        // Allowed with a pending password change: it is the way out of it.
        if (!signedIn) {
          return later(fail('unauthorized', 'Inicia sesión para continuar.'))
        }

        if (scenario === 'error') {
          return later(fail('internal_error', 'Ocurrió un error inesperado.'))
        }

        if (parsed.data.currentPassword !== signedIn.password) {
          return later(invalidField('currentPassword', 'La contraseña actual no es correcta.'))
        }

        // The real one also revokes every other session; there is only one here.
        signedIn.password = parsed.data.newPassword
        signedIn.user = { ...signedIn.user, mustChangePassword: false }

        return later({ ok: true, data: undefined })
      }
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

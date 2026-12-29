// PROTOTYPE (#26): the state the three variants share, so the same filtered list and the
// same Project can be compared across them. Layout is each variant's own. Throwaway.
import type { SessionUser } from '@shared/contracts/auth.contract'
import type { Envelope, Err } from '@shared/contracts/common.contract'
import type { ProjectStatus } from '@shared/contracts/projects.contract'
import type { Permission } from '@shared/permissions'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'

import type { ProtoApi } from './fake-api'

export type ModuleId = 'projects' | 'clients' | 'users' | 'roles'

export type Route = {
  module: ModuleId
  projectId: string | null
}

export type SortField = 'name' | 'status' | 'startDate' | 'createdAt'

export type ListState = {
  search: string
  status: ProjectStatus | null
  clientId: string | null
  sortBy: SortField
  sortDirection: 'asc' | 'desc'
  page: number
}

export const INITIAL_LIST: ListState = {
  search: '',
  status: null,
  clientId: null,
  sortBy: 'createdAt',
  sortDirection: 'desc',
  page: 1
}

export type Proto = {
  api: ProtoApi
  session: SessionUser
  route: Route
  navigate: (route: Partial<Route>) => void
  list: ListState
  // Any change other than the page goes back to page 1.
  setList: (changes: Partial<ListState>) => void
  notify: (message: string) => void
}

export const ProtoContext = createContext<Proto | null>(null)

export const ForbiddenContext = createContext<() => void>(() => {})

export function useProto(): Proto {
  const proto = useContext(ProtoContext)

  if (!proto) {
    throw new Error('ProtoContext missing')
  }

  return proto
}

export function can(session: SessionUser, permission: Permission): boolean {
  return session.permissions.includes(permission)
}

export function roleLabel(session: SessionUser): string {
  return session.isAdmin ? 'Administrador principal' : session.role.name
}

export function visibleModules(session: SessionUser): ModuleId[] {
  return [
    ...(can(session, 'projects:read') ? (['projects'] as const) : []),
    ...(can(session, 'clients:read') ? (['clients'] as const) : []),
    ...(session.isAdmin ? (['users', 'roles'] as const) : [])
  ]
}

type Settled<T> = { load: unknown; attempt: number; result: Envelope<T> }

export type Query<T> = {
  data: T | undefined
  error: Err['error'] | undefined
  loading: boolean
  retry: () => void
}

// `load` must be memoised: a new identity is a new request.
function useQuery<T>(
  load: (() => Promise<Envelope<T>>) | null,
  { keepPrevious = false } = {}
): Query<T> {
  const onForbidden = useContext(ForbiddenContext)
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!load) {
      return
    }

    let current = true

    void load().then((result) => {
      if (!current) {
        return
      }

      setSettled({ load, attempt, result })

      if (!result.ok && result.error.code === 'forbidden') {
        onForbidden()
      }
    })

    return () => {
      current = false
    }
  }, [load, attempt, onForbidden])

  const fresh = settled !== null && settled.load === load && settled.attempt === attempt
  const result = fresh || (keepPrevious && settled?.result.ok) ? settled?.result : undefined

  return {
    data: result?.ok ? result.data : undefined,
    error: result && !result.ok ? result.error : undefined,
    loading: !fresh,
    retry: () => setAttempt((current) => current + 1)
  }
}

function useDebounced(value: string, delay = 200): string {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)

    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}

export function useProjectList() {
  const { api, list } = useProto()
  const { status, clientId, sortBy, sortDirection, page } = list
  const search = useDebounced(list.search)

  const load = useCallback(
    () =>
      api.projects.list({
        page,
        search: search.trim() || undefined,
        status: status ?? undefined,
        clientId: clientId ?? undefined,
        sortBy,
        sortDirection
      }),
    [api, page, search, status, clientId, sortBy, sortDirection]
  )

  const query = useQuery(load, { keepPrevious: true })

  return {
    ...query,
    loading: query.loading || search !== list.search,
    filtered: Boolean(list.search.trim() || list.status || list.clientId)
  }
}

export function useProject(id: string | null) {
  const { api } = useProto()
  const load = useCallback(() => api.projects.get({ id: id as string }), [api, id])

  return useQuery(id ? load : null)
}

export function useClientOptions() {
  const { api, session } = useProto()
  const load = useCallback(() => api.clients.list({ pageSize: 100 }), [api])

  return useQuery(can(session, 'clients:read') ? load : null).data?.items ?? []
}

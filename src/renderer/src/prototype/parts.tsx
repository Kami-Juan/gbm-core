// PROTOTYPE (#26): small pieces the variants share. Layouts stay in each variant.
import type { Err } from '@shared/contracts/common.contract'
import { PROJECT_STATUSES, type ProjectStatus } from '@shared/contracts/projects.contract'
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Inbox,
  KeyRound,
  Lock,
  LogOut,
  Search,
  SearchX,
  type Users,
  X
} from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

import { MODULE_ICONS, MODULE_LABELS, STATUS_LABELS } from './format'
import { can, type ModuleId, roleLabel, useClientOptions, useProto } from './store'

const STATUS_STYLES: Record<ProjectStatus, string> = {
  draft: 'border-status-neutral/30 bg-status-neutral/15 text-status-neutral',
  active: 'border-status-active/30 bg-status-active/15 text-status-active',
  on_hold: 'border-status-paused/30 bg-status-paused/15 text-status-paused',
  completed: 'border-status-done/30 bg-status-done/15 text-status-done',
  cancelled: 'border-status-neutral/30 bg-transparent text-muted-foreground'
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge className={STATUS_STYLES[status]} variant="outline">
      {status === 'cancelled' && <Ban aria-hidden="true" />}
      {STATUS_LABELS[status]}
    </Badge>
  )
}

export function Message({
  icon: Icon,
  title,
  children,
  action,
  tone = 'muted'
}: {
  icon: typeof Users
  title: string
  children?: ReactNode
  action?: ReactNode
  tone?: 'muted' | 'error'
}) {
  return (
    <div
      className="flex flex-col items-center gap-3 px-6 py-14 text-center"
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon
        aria-hidden="true"
        className={cn('size-8', tone === 'error' ? 'text-error' : 'text-muted-foreground')}
      />
      <p className="text-base font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action}
    </div>
  )
}

export function ErrorMessage({ error, retry }: { error: Err['error']; retry: () => void }) {
  return (
    <Message
      action={
        <Button onClick={retry} variant="outline">
          Reintentar
        </Button>
      }
      icon={CircleAlert}
      title="No se pudo cargar"
      tone="error"
    >
      <p>{error.message}</p>
      {error.requestId && (
        <p className="mt-2">
          Referencia: <code className="text-xs select-all">{error.requestId}</code>
        </p>
      )}
    </Message>
  )
}

export function NotFoundMessage({ back }: { back: () => void }) {
  return (
    <Message
      action={
        <Button onClick={back} variant="outline">
          Volver a la lista
        </Button>
      }
      icon={SearchX}
      title="Ya no está disponible"
    >
      El proyecto fue archivado o dejó de existir.
    </Message>
  )
}

// The states a list has instead of rows. Null when there are rows to show.
export function ListFallback({
  query,
  filtered,
  skeleton
}: {
  query: {
    data: { total: number } | undefined
    error: Err['error'] | undefined
    loading: boolean
    retry: () => void
  }
  filtered: boolean
  skeleton: ReactElement
}) {
  const { session, setList, notify } = useProto()

  if (query.error) {
    // The session reload that follows takes this screen away.
    return query.error.code === 'forbidden' ? (
      skeleton
    ) : (
      <ErrorMessage error={query.error} retry={query.retry} />
    )
  }

  // An empty result that is about to be replaced says nothing yet.
  if (!query.data || (query.loading && query.data.total === 0)) {
    return (
      <div aria-busy="true" aria-label="Cargando proyectos" role="status">
        {skeleton}
      </div>
    )
  }

  if (query.data.total > 0) {
    return null
  }

  if (filtered) {
    return (
      <Message
        action={
          <Button
            onClick={() => setList({ search: '', status: null, clientId: null })}
            variant="outline"
          >
            Limpiar búsqueda y filtros
          </Button>
        }
        icon={SearchX}
        title="Sin resultados"
      >
        Ningún proyecto coincide. Prueba con otro nombre, dirección o filtro.
      </Message>
    )
  }

  const canCreate = can(session, 'projects:create')

  return (
    <Message
      action={
        canCreate && (
          <Button
            onClick={() => notify('Crear proyectos se prototipa en el paso 3 (#28).')}
            variant="outline"
          >
            Crear el primer proyecto
          </Button>
        )
      }
      icon={Inbox}
      title="Todavía no hay proyectos"
    >
      {canCreate
        ? 'Cuando registres un proyecto aparecerá en esta lista.'
        : 'Cuando alguien registre un proyecto aparecerá en esta lista.'}
    </Message>
  )
}

export function SearchInput({
  className,
  inputClassName
}: {
  className?: string
  inputClassName?: string
}) {
  const { list, setList } = useProto()

  return (
    <div className={cn('relative', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        aria-label="Buscar proyectos"
        className={cn('px-8', inputClassName)}
        maxLength={100}
        onChange={(event) => setList({ search: event.target.value })}
        placeholder="Buscar por nombre o dirección"
        value={list.search}
      />
      {list.search && (
        <button
          aria-label="Borrar búsqueda"
          className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
          onClick={() => setList({ search: '' })}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}

export function StatusFilter({ className, short }: { className?: string; short?: boolean }) {
  const { list, setList } = useProto()

  return (
    <Select
      onValueChange={(value) =>
        setList({ status: value === 'all' ? null : (value as ProjectStatus) })
      }
      value={list.status ?? 'all'}
    >
      <SelectTrigger aria-label="Filtrar por status" className={className}>
        <SelectValue>{short && !list.status ? 'Status: todos' : undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="all">Todos los status</SelectItem>
        {PROJECT_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {STATUS_LABELS[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

// Absent without `clients:read`.
export function ClientFilter({ className, short }: { className?: string; short?: boolean }) {
  const { session, list, setList } = useProto()
  const clients = useClientOptions()

  if (!can(session, 'clients:read')) {
    return null
  }

  return (
    <Select
      onValueChange={(value) => setList({ clientId: value === 'all' ? null : value })}
      value={list.clientId ?? 'all'}
    >
      <SelectTrigger aria-label="Filtrar por cliente" className={className}>
        <SelectValue>{short && !list.clientId ? 'Cliente: todos' : undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="all">Todos los clientes</SelectItem>
        {clients.map((client) => (
          <SelectItem key={client.id} value={client.id}>
            {client.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function Pager({
  data
}: {
  data: { page: number; pageSize: number; total: number; totalPages: number }
}) {
  const { setList } = useProto()
  const from = (data.page - 1) * data.pageSize + 1
  const to = Math.min(data.page * data.pageSize, data.total)

  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground tabular-nums" role="status">
        {from}–{to} de {data.total}
      </p>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          Página {data.page} de {data.totalPages}
        </span>
        <Button
          aria-label="Página anterior"
          disabled={data.page <= 1}
          onClick={() => setList({ page: data.page - 1 })}
          size="icon"
          variant="outline"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          aria-label="Página siguiente"
          disabled={data.page >= data.totalPages}
          onClick={() => setList({ page: data.page + 1 })}
          size="icon"
          variant="outline"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}

export function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-xs font-medium',
        className
      )}
    >
      {name
        .split(' ')
        .slice(0, 2)
        .map((word) => word[0])
        .join('')}
    </span>
  )
}

export function AccountMenu({
  trigger,
  side = 'bottom'
}: {
  trigger: ReactElement
  side?: 'top' | 'right' | 'bottom'
}) {
  const { session, notify } = useProto()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" side={side}>
        <DropdownMenuLabel>
          <p className="truncate">{session.name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{roleLabel(session)}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => notify('La cuenta se prototipa en el paso 2 (#27).')}>
          <KeyRound aria-hidden="true" />
          Cambiar contraseña
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => notify('La cuenta se prototipa en el paso 2 (#27).')}>
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const MODULE_STEPS: Record<Exclude<ModuleId, 'projects'>, string> = {
  clients: 'paso 4 (#29)',
  users: 'paso 5 (#30)',
  roles: 'paso 6 (#31)'
}

// A link only for those who can read Clients.
export function ClientName({ name }: { name: string }) {
  const { session, navigate } = useProto()

  if (!can(session, 'clients:read')) {
    return name
  }

  return (
    <button
      className="cursor-pointer text-link hover:underline"
      onClick={() => navigate({ module: 'clients', projectId: null })}
      type="button"
    >
      {name}
    </button>
  )
}

// What a variant shows where Projects do not go.
export function OtherScreen() {
  const { session, route } = useProto()

  if (route.module === 'projects') {
    return can(session, 'projects:read') ? null : (
      <Message icon={Lock} title="No tienes acceso todavía">
        Tu Role no tiene Permissions. Pide al Administrador principal que te los asigne.
      </Message>
    )
  }

  return (
    <Message icon={MODULE_ICONS[route.module]} title={MODULE_LABELS[route.module]}>
      Esta pantalla se prototipa en el {MODULE_STEPS[route.module]}.
    </Message>
  )
}

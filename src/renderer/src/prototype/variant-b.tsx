// PROTOTYPE (#26). Variant B: icon rail, list column and a detail pane that is always
// there. No table and no page change: browsing Projects one after another is the job.
import type { ProjectStatus } from '@shared/contracts/projects.contract'
import {
  Archive,
  ArrowDownNarrowWide,
  ArrowUpDown,
  ArrowUpNarrowWide,
  CalendarDays,
  FolderOpen,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus
} from 'lucide-react'
import { type KeyboardEvent, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

import { formatDate, MODULE_ICONS, MODULE_LABELS, STATUS_LABELS, statusSteps } from './format'
import {
  AccountMenu,
  ClientFilter,
  ClientName,
  ErrorMessage,
  Initials,
  ListFallback,
  Message,
  NotFoundMessage,
  OtherScreen,
  Pager,
  SearchInput,
  StatusBadge,
  StatusFilter
} from './parts'
import { can, type SortField, useProject, useProjectList, useProto, visibleModules } from './store'

export function VariantB() {
  const { session, route, navigate } = useProto()

  return (
    <div className="flex h-svh">
      <nav
        aria-label="Módulos"
        className="flex w-20 shrink-0 flex-col items-center gap-1 border-r py-3"
      >
        <span className="mb-3 text-xs font-semibold tracking-widest">GBM</span>
        {visibleModules(session).map((module) => {
          const Icon = MODULE_ICONS[module]
          const active = route.module === module

          return (
            <button
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-16 cursor-pointer flex-col items-center gap-1 rounded-md py-2 text-[11px]',
                active
                  ? 'bg-accent text-link'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
              key={module}
              onClick={() => navigate({ module, projectId: null })}
              type="button"
            >
              <Icon aria-hidden="true" className="size-5" />
              {MODULE_LABELS[module]}
            </button>
          )
        })}
        <div className="mt-auto">
          <AccountMenu
            side="right"
            trigger={
              <button
                aria-label={`Cuenta de ${session.name}`}
                className="cursor-pointer rounded-full"
                type="button"
              >
                <Initials name={session.name} />
              </button>
            }
          />
        </div>
      </nav>

      {route.module === 'projects' && can(session, 'projects:read') ? (
        <Projects />
      ) : (
        <main className="min-w-0 flex-1 pt-10">
          <OtherScreen />
        </main>
      )}
    </div>
  )
}

const SORT_LABELS: Record<SortField, string> = {
  createdAt: 'Fecha de creación',
  name: 'Nombre',
  status: 'Status',
  startDate: 'Fecha de inicio'
}

function SortControl() {
  const { list, setList } = useProto()
  const Icon = list.sortDirection === 'asc' ? ArrowUpNarrowWide : ArrowDownNarrowWide

  return (
    <div className="flex gap-2">
      <Select
        onValueChange={(value) => setList({ sortBy: value as SortField })}
        value={list.sortBy}
      >
        <SelectTrigger aria-label="Ordenar por" className="flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        aria-label={
          list.sortDirection === 'asc'
            ? 'Orden ascendente, cambiar a descendente'
            : 'Orden descendente, cambiar a ascendente'
        }
        onClick={() => setList({ sortDirection: list.sortDirection === 'asc' ? 'desc' : 'asc' })}
        size="icon"
        variant="outline"
      >
        <Icon aria-hidden="true" />
      </Button>
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="divide-y">
      {Array.from({ length: 7 }, (_, index) => (
        <div className="space-y-2 px-3 py-3" key={index}>
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  )
}

function Projects() {
  const { session, route, navigate, notify } = useProto()
  const query = useProjectList()
  const rows = useRef<HTMLUListElement>(null)
  const items = query.error ? [] : (query.data?.items ?? [])
  // The first of the page until one is chosen, so the pane is never blank.
  const [dismissed, setDismissed] = useState(false)
  const selectedId = route.projectId ?? (dismissed ? null : (items[0]?.id ?? null))

  function dismiss() {
    setDismissed(true)
    navigate({ projectId: null })
  }

  function move(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }

    event.preventDefault()

    const current = items.findIndex((project) => project.id === selectedId)
    const next = current + (event.key === 'ArrowDown' ? 1 : -1)
    const project = items[next]

    if (project) {
      navigate({ projectId: project.id })
      rows.current?.querySelectorAll('button')[next]?.focus()
    }
  }

  return (
    <>
      <section className="flex w-84 shrink-0 flex-col border-r">
        <div className="space-y-2 border-b p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-semibold">Proyectos</h1>
            {can(session, 'projects:create') && (
              <Button onClick={() => notify('Crear proyectos se prototipa en el paso 3 (#28).')}>
                <Plus aria-hidden="true" />
                Nuevo
              </Button>
            )}
          </div>
          <SearchInput />
          <div className="flex gap-2">
            <StatusFilter className="min-w-0 flex-1" short />
            <ClientFilter className="min-w-0 flex-1" short />
          </div>
          <SortControl />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <ListFallback filtered={query.filtered} query={query} skeleton={<ListSkeleton />} />
          {items.length > 0 && (
            <ul
              aria-label="Proyectos"
              className={cn('divide-y', query.loading && 'opacity-60')}
              onKeyDown={move}
              ref={rows}
            >
              {items.map((project) => {
                const selected = project.id === selectedId

                return (
                  <li key={project.id}>
                    <button
                      aria-current={selected ? 'true' : undefined}
                      className={cn(
                        'block w-full cursor-pointer space-y-1 px-3 py-2.5 text-left -outline-offset-2',
                        selected ? 'bg-accent' : 'hover:bg-card'
                      )}
                      onClick={() => navigate({ projectId: project.id })}
                      type="button"
                    >
                      <span className={cn('block truncate font-medium', selected && 'text-link')}>
                        {project.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {project.address}
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">
                          {project.client.name}
                        </span>
                        <StatusBadge status={project.status} />
                      </span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {formatDate(project.startDate)} → {formatDate(project.endDate)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* The bottom padding keeps the pager above the prototype bar. */}
        {items.length > 0 && query.data && (
          <div className="border-t px-3 pt-3 pb-16">
            <Pager data={query.data} />
          </div>
        )}
      </section>

      <main className="min-w-0 flex-1 overflow-y-auto">
        {selectedId ? (
          <Detail back={dismiss} id={selectedId} />
        ) : (
          <Message icon={FolderOpen} title="Ningún proyecto seleccionado" />
        )}
      </main>
    </>
  )
}

// En pausa hangs from Activo: it goes back there and cannot complete.
const LIFE_CYCLE = ['draft', 'active', 'completed'] as const

function Stage({ status, current }: { status: ProjectStatus; current: ProjectStatus }) {
  return (
    <span
      aria-current={status === current ? 'step' : undefined}
      className={cn(
        'rounded-full border px-2.5 py-1 whitespace-nowrap',
        status === current ? 'border-link bg-accent font-medium text-link' : 'text-muted-foreground'
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}

function Detail({ id, back }: { id: string; back: () => void }) {
  const { session, notify } = useProto()
  const { data: project, error, retry } = useProject(id)

  if (error && error.code !== 'forbidden') {
    return error.code === 'not_found' ? (
      <NotFoundMessage back={back} />
    ) : (
      <ErrorMessage error={error} retry={retry} />
    )
  }

  if (!project) {
    return (
      <div aria-busy="true" aria-label="Cargando proyecto" className="space-y-4 p-6" role="status">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  const canUpdate = can(session, 'projects:update')

  return (
    <article className="mx-auto max-w-3xl px-6 pt-6 pb-24">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold text-balance">{project.name}</h2>
          <p className="mt-1 text-muted-foreground">
            <ClientName name={project.client.name} />
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {canUpdate && (
            <Button
              onClick={() => notify('Editar se prototipa en el paso 3 (#28).')}
              variant="outline"
            >
              <Pencil aria-hidden="true" />
              Editar
            </Button>
          )}
          {can(session, 'projects:delete') && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button aria-label="Más acciones" size="icon" variant="ghost">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-error focus:text-error"
                  onSelect={() => notify('Archivar se prototipa en el paso 3 (#28).')}
                >
                  <Archive aria-hidden="true" className="text-error" />
                  Archivar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <section aria-label="Status" className="mt-5 rounded-lg border bg-card p-4">
        {project.status === 'cancelled' ? (
          <StatusBadge status="cancelled" />
        ) : (
          <ol className="flex items-start gap-2 text-xs">
            {LIFE_CYCLE.map((status, index) => (
              <li className="flex flex-1 items-start gap-2 last:flex-none" key={status}>
                <span className="flex flex-col items-center gap-1">
                  <Stage current={project.status} status={status} />
                  {status === 'active' && (
                    <>
                      <ArrowUpDown aria-hidden="true" className="size-3 text-muted-foreground" />
                      <Stage current={project.status} status="on_hold" />
                    </>
                  )}
                </span>
                {index < LIFE_CYCLE.length - 1 && (
                  <span aria-hidden="true" className="mt-3 h-px flex-1 bg-border" />
                )}
              </li>
            ))}
          </ol>
        )}
        {statusSteps(project.status).length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">Status final: ya no cambia.</p>
        ) : (
          canUpdate && (
            <div className="mt-3 flex flex-wrap gap-2">
              {statusSteps(project.status).map((step) => (
                <Button
                  key={step.to}
                  onClick={() => notify('Cambiar el status se prototipa en el paso 3 (#28).')}
                  variant="outline"
                >
                  <step.icon aria-hidden="true" />
                  {step.label}
                </Button>
              ))}
            </div>
          )
        )}
      </section>

      <dl className="mt-5 space-y-3">
        <div className="flex gap-3">
          <dt>
            <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="sr-only">Dirección</span>
          </dt>
          <dd>{project.address}</dd>
        </div>
        <div className="flex gap-3">
          <dt>
            <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="sr-only">Fechas</span>
          </dt>
          <dd className="tabular-nums">
            Inicio {formatDate(project.startDate)} · Fin {formatDate(project.endDate)}
          </dd>
        </div>
      </dl>

      <section className="mt-6 border-t pt-5">
        <h3 className="mb-2 font-medium">Descripción</h3>
        <p className="leading-relaxed">{project.description ?? 'Sin descripción.'}</p>
      </section>

      <p className="mt-6 text-xs text-muted-foreground">
        Creado por {project.createdBy.name} el {formatDate(project.createdAt)} · Última edición{' '}
        {formatDate(project.updatedAt)}
      </p>
    </article>
  )
}

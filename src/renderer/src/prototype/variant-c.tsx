// PROTOTYPE (#26). Variant C: no sidebar. Modules across the top, Project Status as tabs
// over a full-width table, detail in a side panel that leaves the list in place.
import { PROJECT_STATUSES, type ProjectStatus } from '@shared/contracts/projects.contract'
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Pencil, Plus } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

import { formatDate, MODULE_ICONS, MODULE_LABELS, STATUS_LABELS, statusSteps } from './format'
import {
  AccountMenu,
  ClientFilter,
  ErrorMessage,
  Initials,
  ListFallback,
  NotFoundMessage,
  OtherScreen,
  Pager,
  SearchInput,
  StatusBadge
} from './parts'
import { can, type SortField, useProject, useProjectList, useProto, visibleModules } from './store'

export function VariantC() {
  const { session, route, navigate } = useProto()

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-12 shrink-0 items-center gap-6 border-b px-5">
        <span className="text-sm font-semibold tracking-wide">GBM Core</span>
        <nav aria-label="Módulos" className="flex h-full gap-1">
          {visibleModules(session).map((module) => {
            const Icon = MODULE_ICONS[module]
            const active = route.module === module

            return (
              <button
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-full cursor-pointer items-center gap-2 border-b-2 px-3 text-sm',
                  active
                    ? 'border-link text-link'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
                key={module}
                onClick={() => navigate({ module, projectId: null })}
                type="button"
              >
                <Icon aria-hidden="true" className="size-4" />
                {MODULE_LABELS[module]}
              </button>
            )
          })}
        </nav>
        <div className="ml-auto">
          <AccountMenu
            trigger={
              <button
                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-accent"
                type="button"
              >
                <Initials name={session.name} />
                {session.name}
                <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
              </button>
            }
          />
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-5 pt-4 pb-24">
          {route.module === 'projects' && can(session, 'projects:read') ? (
            <Projects />
          ) : (
            <OtherScreen />
          )}
        </div>
      </main>
    </div>
  )
}

function StatusTabs() {
  const { list, setList } = useProto()
  const tabs: (ProjectStatus | null)[] = [null, ...PROJECT_STATUSES]

  return (
    <div aria-label="Filtrar por status" className="flex gap-1 border-b" role="group">
      {tabs.map((status) => (
        <button
          aria-pressed={list.status === status}
          className={cn(
            '-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm',
            list.status === status
              ? 'border-link font-medium text-link'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
          key={status ?? 'all'}
          onClick={() => setList({ status })}
          type="button"
        >
          {status ? STATUS_LABELS[status] : 'Todos'}
        </button>
      ))}
    </div>
  )
}

function SortableHead({
  field,
  children,
  className
}: {
  field: SortField
  children: ReactNode
  className?: string
}) {
  const { list, setList } = useProto()
  const active = list.sortBy === field
  const Icon = !active ? ArrowUpDown : list.sortDirection === 'asc' ? ArrowUp : ArrowDown

  return (
    <TableHead
      aria-sort={!active ? 'none' : list.sortDirection === 'asc' ? 'ascending' : 'descending'}
      className={className}
    >
      <button
        className="flex cursor-pointer items-center gap-1 rounded-sm hover:text-foreground"
        onClick={() =>
          setList({
            sortBy: field,
            sortDirection: active && list.sortDirection === 'asc' ? 'desc' : 'asc'
          })
        }
        type="button"
      >
        {children}
        <Icon aria-hidden="true" className={cn('size-3.5', active && 'text-link')} />
      </button>
    </TableHead>
  )
}

function TableSkeleton() {
  return (
    <div className="space-y-px">
      {Array.from({ length: 10 }, (_, index) => (
        <div className="flex h-10 items-center gap-6 px-2" key={index}>
          <Skeleton className="h-3.5 w-64" />
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="ml-auto h-3.5 w-48" />
        </div>
      ))}
    </div>
  )
}

function Projects() {
  const { session, route, list, setList, navigate, notify } = useProto()
  const query = useProjectList()
  const hasRows = !query.error && (query.data?.total ?? 0) > 0

  return (
    <>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h1 className="mb-1 text-xl font-semibold">Proyectos</h1>
          <StatusTabs />
        </div>
        {can(session, 'projects:create') && (
          <Button onClick={() => notify('Crear proyectos se prototipa en el paso 3 (#28).')}>
            <Plus aria-hidden="true" />
            Nuevo proyecto
          </Button>
        )}
      </div>

      <div className="mb-3 flex items-center gap-2">
        <SearchInput className="w-80" />
        <ClientFilter className="w-52" />
        <Button
          aria-pressed={list.sortBy === 'createdAt'}
          className="ml-auto aria-pressed:text-link"
          onClick={() =>
            setList({
              sortBy: 'createdAt',
              sortDirection:
                list.sortBy === 'createdAt' && list.sortDirection === 'desc' ? 'asc' : 'desc'
            })
          }
          variant="ghost"
        >
          {list.sortBy === 'createdAt' && list.sortDirection === 'asc'
            ? 'Más antiguos primero'
            : 'Más nuevos primero'}
        </Button>
      </div>

      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <SortableHead field="name">Proyecto</SortableHead>
            <TableHead className="w-48">Cliente</TableHead>
            <SortableHead className="w-32" field="status">
              Status
            </SortableHead>
            <SortableHead className="w-60" field="startDate">
              Inicio – Fin
            </SortableHead>
          </TableRow>
        </TableHeader>
        {hasRows && (
          <TableBody className={query.loading ? 'opacity-60' : undefined}>
            {query.data?.items.map((project) => (
              <TableRow
                className="cursor-pointer"
                data-state={project.id === route.projectId ? 'selected' : undefined}
                key={project.id}
                onClick={() => navigate({ projectId: project.id })}
              >
                <TableCell>
                  <button className="block max-w-full cursor-pointer text-left" type="button">
                    <span className="block truncate font-medium">{project.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {project.address}
                    </span>
                  </button>
                </TableCell>
                <TableCell className="truncate">{project.client.name}</TableCell>
                <TableCell>
                  <StatusBadge status={project.status} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatDate(project.startDate)} – {formatDate(project.endDate)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        )}
      </Table>
      <ListFallback filtered={query.filtered} query={query} skeleton={<TableSkeleton />} />

      {hasRows && query.data && (
        <div className="mt-3">
          <Pager data={query.data} />
        </div>
      )}

      <Panel />
    </>
  )
}

function Panel() {
  const { route, navigate } = useProto()
  const close = () => navigate({ projectId: null })

  return (
    <Sheet modal={false} onOpenChange={(open) => !open && close()} open={route.projectId !== null}>
      <SheetContent
        className="w-[28rem] gap-0 bg-card sm:max-w-none"
        // The list stays usable: clicking another row swaps the panel.
        onInteractOutside={(event) => event.preventDefault()}
      >
        {route.projectId && <PanelBody close={close} id={route.projectId} />}
      </SheetContent>
    </Sheet>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function PanelBody({ id, close }: { id: string; close: () => void }) {
  const { session, navigate, notify } = useProto()
  const { data: project, error, retry } = useProject(id)

  if (!project) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Proyecto</SheetTitle>
          <SheetDescription className="sr-only">Detalle del proyecto</SheetDescription>
        </SheetHeader>
        {error && error.code !== 'forbidden' ? (
          error.code === 'not_found' ? (
            <NotFoundMessage back={close} />
          ) : (
            <ErrorMessage error={error} retry={retry} />
          )
        ) : (
          <div aria-busy="true" aria-label="Cargando proyecto" className="space-y-3 px-4">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}
      </>
    )
  }

  const canUpdate = can(session, 'projects:update')
  const steps = canUpdate ? statusSteps(project.status) : []

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="text-xl">{project.name}</SheetTitle>
        <SheetDescription className="sr-only">Detalle del proyecto</SheetDescription>
        <div>
          <StatusBadge status={project.status} />
        </div>
      </SheetHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <dl className="divide-y">
          <Row label="Cliente">
            {can(session, 'clients:read') ? (
              <button
                className="cursor-pointer text-link hover:underline"
                onClick={() => navigate({ module: 'clients', projectId: null })}
                type="button"
              >
                {project.client.name}
              </button>
            ) : (
              project.client.name
            )}
          </Row>
          <Row label="Dirección">{project.address}</Row>
          <Row label="Inicio">{formatDate(project.startDate)}</Row>
          <Row label="Fin">{formatDate(project.endDate)}</Row>
          <Row label="Descripción">
            <span className="leading-relaxed">{project.description ?? '—'}</span>
          </Row>
          <Row label="Creado por">{project.createdBy.name}</Row>
          <Row label="Creado el">{formatDate(project.createdAt)}</Row>
          <Row label="Última edición">{formatDate(project.updatedAt)}</Row>
        </dl>
      </div>

      {(canUpdate || can(session, 'projects:delete')) && (
        // Bottom padding keeps the actions above the prototype bar.
        <div className="space-y-2 border-t p-4 pb-16">
          {steps.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {steps.map((step) => (
                <Button
                  key={step.to}
                  onClick={() => notify('Cambiar el status se prototipa en el paso 3 (#28).')}
                  size="sm"
                  variant={step.to === 'cancelled' ? 'ghost' : 'outline'}
                >
                  <step.icon aria-hidden="true" />
                  {step.label}
                </Button>
              ))}
            </div>
          )}
          <div className="flex justify-between gap-2">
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
              <Button
                className="ml-auto text-error hover:text-error"
                onClick={() => notify('Archivar se prototipa en el paso 3 (#28).')}
                variant="ghost"
              >
                <Archive aria-hidden="true" />
                Archivar
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

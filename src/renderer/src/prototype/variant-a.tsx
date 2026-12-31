// PROTOTYPE (#26, #27). Variant A, refined: sidebar and header are one frame, the content
// is a rounded sheet inside it, and the detail is its own page.
import type { SessionUser } from '@shared/contracts/auth.contract'
import { PROJECT_STATUSES, type ProjectStatus } from '@shared/contracts/projects.contract'
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  CirclePlus,
  DraftingCompass,
  MoreHorizontal,
  Pencil,
  Plus,
  X
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator
} from '@/components/ui/sidebar'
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

import { AccountMenu } from './account-menu'
import { formatDate, MODULE_ICONS, MODULE_LABELS, STATUS_LABELS, statusSteps } from './format'
import {
  ClientName,
  ErrorMessage,
  Initials,
  ListFallback,
  NotFoundMessage,
  OtherScreen,
  Pager,
  SearchInput,
  StatusBadge
} from './parts'
import {
  can,
  isSessionError,
  type ModuleId,
  roleLabel,
  type SortField,
  useClientOptions,
  useProject,
  useProjectList,
  useProto,
  visibleModules
} from './store'

export function VariantA() {
  const { session, route } = useProto()
  const inProjects = route.module === 'projects' && can(session, 'projects:read')
  const projectId = inProjects ? route.projectId : null
  // Read here because the header names the Project too.
  const detail = useProject(projectId)

  return (
    <SidebarProvider
      className="chrome-surface h-svh min-h-0 text-chrome-foreground"
      style={{ '--sidebar-width': 'clamp(12rem, 20vw, 14rem)' } as CSSProperties}
    >
      <Navigation />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 pr-5 pl-6">
          <Trail name={projectId ? (detail.data?.name ?? 'Cargando…') : null} />
          <UserMenu session={session} />
        </header>

        <main className="min-h-0 flex-1 overflow-hidden rounded-tl-[28px] bg-background text-foreground">
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-6xl px-6 pt-7 pb-24 lg:px-8">
              {!inProjects ? <OtherScreen /> : projectId ? <Detail query={detail} /> : <List />}
            </div>
          </div>
        </main>
      </div>
    </SidebarProvider>
  )
}

const NAV_GROUPS: { label: string; modules: ModuleId[] }[] = [
  { label: 'Trabajo', modules: ['projects', 'clients'] },
  { label: 'Administración', modules: ['users', 'roles'] }
]

function Navigation() {
  const { session, route, navigate } = useProto()
  const visible = visibleModules(session)
  const firstGroup = NAV_GROUPS.find((group) =>
    group.modules.some((module) => visible.includes(module))
  )

  return (
    <Sidebar collapsible="none">
      <SidebarHeader className="h-16 flex-row items-center gap-3 px-5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <DraftingCompass aria-hidden="true" className="size-5" />
        </span>
        <span className="text-lg font-bold tracking-tight">GBM Core</span>
      </SidebarHeader>

      {/* The bottom padding keeps the last group above the prototype bar. */}
      <SidebarContent className="gap-0 pt-3 pb-16">
        {NAV_GROUPS.map((group) => {
          const modules = group.modules.filter((module) => visible.includes(module))

          if (modules.length === 0) {
            return null
          }

          // A line separates administration from daily work, unless nothing sits above it.
          return (
            <div key={group.label}>
              {group !== firstGroup && (
                <SidebarSeparator className="mx-5 mb-2 data-[orientation=horizontal]:w-auto" />
              )}
              <SidebarGroup className="px-3">
                <SidebarGroupLabel className="px-3 text-[11px] font-semibold tracking-[0.12em] text-chrome-muted uppercase">
                  {group.label}
                </SidebarGroupLabel>
                <SidebarMenu className="gap-1">
                  {modules.map((module) => {
                    const Icon = MODULE_ICONS[module]
                    const active = route.module === module

                    return (
                      <SidebarMenuItem key={module}>
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-primary dark:bg-chrome-accent"
                          />
                        )}
                        <SidebarMenuButton
                          aria-current={active ? 'page' : undefined}
                          className="h-11 cursor-pointer gap-3 rounded-xl px-3 text-[15px] text-chrome-muted data-[active=true]:font-semibold data-[active=true]:text-white [&>svg]:size-[18px]"
                          isActive={active}
                          onClick={() => navigate({ module, projectId: null })}
                        >
                          <Icon aria-hidden="true" className={cn(active && 'text-chrome-accent')} />
                          <span>{MODULE_LABELS[module]}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroup>
            </div>
          )
        })}
      </SidebarContent>
    </Sidebar>
  )
}

// Where you are, and the way back from a Project.
function Trail({ name }: { name: string | null }) {
  const { route, navigate } = useProto()
  const back = () => navigate({ projectId: null })

  return (
    <div className="flex min-w-0 items-center gap-3">
      {name !== null && (
        <button
          aria-label="Volver a la lista"
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
          onClick={back}
          type="button"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </button>
      )}
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap text-[15px] text-chrome-muted">
          {name === null ? (
            <BreadcrumbItem>
              <BreadcrumbPage className="font-semibold text-white">
                {MODULE_LABELS[route.module]}
              </BreadcrumbPage>
            </BreadcrumbItem>
          ) : (
            <>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <button className="cursor-pointer hover:text-white!" onClick={back} type="button">
                    {MODULE_LABELS[route.module]}
                  </button>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate font-semibold text-white">
                  {name}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  )
}

function UserMenu({ session }: { session: SessionUser }) {
  return (
    <AccountMenu
      trigger={
        <button
          className="flex shrink-0 cursor-pointer items-center gap-3 rounded-full py-1 pr-1 pl-4 transition-colors hover:bg-white/10"
          type="button"
        >
          <span className="text-right leading-tight">
            <span className="block text-[15px] font-semibold">{session.username}</span>
            <span className="block text-xs text-chrome-muted">{roleLabel(session)}</span>
          </span>
          <Initials
            className="size-10 border-2 border-white/25 bg-primary text-sm font-bold text-primary-foreground"
            name={session.name}
          />
        </button>
      }
    />
  )
}

type Option = { value: string; label: string; dot?: string }

// A dashed pill that invites; once chosen it fills up and carries its own way out.
function FilterChip({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string | null
  options: Option[]
  onChange: (value: string | null) => void
}) {
  const selected = options.find((option) => option.value === value)

  return (
    <div
      className={cn(
        'flex h-11 items-center rounded-full border transition-colors',
        selected
          ? 'border-primary/40 bg-primary/10 text-link'
          : 'border-dashed border-input hover:border-primary/60 hover:bg-accent'
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex h-full cursor-pointer items-center gap-2 rounded-full pl-4 text-[15px] font-medium',
            selected ? 'pr-2' : 'pr-4'
          )}
        >
          {selected ? (
            <ChevronDown aria-hidden="true" className="size-4" />
          ) : (
            <CirclePlus aria-hidden="true" className="size-4 text-primary" />
          )}
          {label}
          {selected && <span className="max-w-44 truncate font-bold">{selected.label}</span>}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56 rounded-2xl p-2">
          <DropdownMenuRadioGroup onValueChange={onChange} value={value ?? ''}>
            {options.map((option) => (
              <DropdownMenuRadioItem
                className="h-10 cursor-pointer gap-2.5 rounded-xl text-[15px]"
                key={option.value}
                value={option.value}
              >
                {option.dot && (
                  <span aria-hidden="true" className={cn('size-2.5 rounded-full', option.dot)} />
                )}
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected && (
        <button
          aria-label={`Quitar filtro de ${label}`}
          className="mr-1.5 flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-primary/15"
          onClick={() => onChange(null)}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}

const STATUS_DOTS: Record<ProjectStatus, string> = {
  draft: 'bg-status-neutral',
  active: 'bg-status-active',
  on_hold: 'bg-status-paused',
  completed: 'bg-status-done',
  cancelled: 'border border-status-neutral'
}

function Filters() {
  const { session, list, setList } = useProto()
  const clients = useClientOptions()

  return (
    <div className="flex flex-wrap items-center gap-2.5 p-4">
      <SearchInput
        className="w-full max-w-80 min-w-60 flex-1"
        inputClassName="h-11 rounded-full pl-10 text-[15px] shadow-sm"
      />
      <FilterChip
        label="Status"
        onChange={(status) => setList({ status: status as ProjectStatus | null })}
        options={PROJECT_STATUSES.map((status) => ({
          value: status,
          label: STATUS_LABELS[status],
          dot: STATUS_DOTS[status]
        }))}
        value={list.status}
      />
      {can(session, 'clients:read') && (
        <FilterChip
          label="Cliente"
          onChange={(clientId) => setList({ clientId })}
          options={clients.map((client) => ({ value: client.id, label: client.name }))}
          value={list.clientId}
        />
      )}
      {(list.search || list.status || list.clientId) && (
        <button
          className="ml-1 cursor-pointer rounded-sm text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          onClick={() => setList({ search: '', status: null, clientId: null })}
          type="button"
        >
          Limpiar todo
        </button>
      )}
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
  const Icon = !active ? ChevronsUpDown : list.sortDirection === 'asc' ? ChevronUp : ChevronDown

  // Ascending, then descending, then back to newest first.
  function cycle() {
    if (!active) {
      setList({ sortBy: field, sortDirection: 'asc' })
    } else if (list.sortDirection === 'asc') {
      setList({ sortDirection: 'desc' })
    } else {
      setList({ sortBy: 'createdAt', sortDirection: 'desc' })
    }
  }

  return (
    <TableHead
      aria-sort={!active ? 'none' : list.sortDirection === 'asc' ? 'ascending' : 'descending'}
      className={cn('text-muted-foreground', className)}
    >
      <button
        className="-mx-1 flex cursor-pointer items-center gap-1 rounded-sm px-1 hover:text-foreground"
        onClick={cycle}
        type="button"
      >
        {children}
        <Icon aria-hidden="true" className={active ? 'size-3.5 text-link' : 'size-3.5'} />
      </button>
    </TableHead>
  )
}

function TableSkeleton() {
  return (
    <div className="divide-y">
      {Array.from({ length: 8 }, (_, index) => (
        <div className="flex h-16 items-center gap-6 px-5" key={index}>
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-4 w-40" />
        </div>
      ))}
    </div>
  )
}

function List() {
  const { session, navigate, notify } = useProto()
  const query = useProjectList()
  const hasRows = !query.error && (query.data?.total ?? 0) > 0

  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-tight">Proyectos</h1>
        {can(session, 'projects:create') && (
          <Button
            className="h-12 rounded-2xl px-6 text-base font-semibold shadow-lg shadow-primary/30 has-[>svg]:px-6"
            onClick={() => notify('Crear proyectos se prototipa en el paso 3 (#28).')}
          >
            <Plus aria-hidden="true" className="size-5" />
            Nuevo proyecto
          </Button>
        )}
      </header>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <Filters />
        <Table className="table-fixed">
          <TableHeader className="border-t bg-muted">
            <TableRow>
              <SortableHead className="px-5" field="name">
                Nombre
              </SortableHead>
              <TableHead className="w-32 text-muted-foreground lg:w-48">Cliente</TableHead>
              <SortableHead className="w-28 lg:w-30" field="status">
                Status
              </SortableHead>
              <SortableHead className="w-26 lg:w-28" field="startDate">
                Inicio
              </SortableHead>
              <TableHead className="w-26 text-muted-foreground lg:w-28">Fin</TableHead>
            </TableRow>
          </TableHeader>
          {hasRows && (
            <TableBody className={query.loading ? 'opacity-60' : undefined}>
              {query.data?.items.map((project) => (
                <TableRow
                  className="h-16 cursor-pointer hover:bg-accent"
                  key={project.id}
                  onClick={() => navigate({ projectId: project.id })}
                >
                  <TableCell className="px-5">
                    <button className="block max-w-full cursor-pointer text-left" type="button">
                      <span className="block truncate text-[15px] font-semibold">
                        {project.name}
                      </span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {project.address}
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="truncate">{project.client.name}</TableCell>
                  <TableCell>
                    <StatusBadge status={project.status} />
                  </TableCell>
                  <TableCell className="tabular-nums">{formatDate(project.startDate)}</TableCell>
                  <TableCell className="tabular-nums">{formatDate(project.endDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          )}
        </Table>
        <ListFallback filtered={query.filtered} query={query} skeleton={<TableSkeleton />} />
        {hasRows && query.data && (
          <div className="border-t px-5 py-3">
            <Pager data={query.data} />
          </div>
        )}
      </div>
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-[15px]">{children}</dd>
    </div>
  )
}

function Detail({ query }: { query: ReturnType<typeof useProject> }) {
  const { session, navigate, notify } = useProto()
  const { data: project, error, retry } = query

  if (error && !isSessionError(error)) {
    return error.code === 'not_found' ? (
      <NotFoundMessage back={() => navigate({ projectId: null })} />
    ) : (
      <ErrorMessage error={error} retry={retry} />
    )
  }

  if (!project) {
    return (
      <div aria-busy="true" aria-label="Cargando proyecto" className="space-y-4" role="status">
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-11 w-64" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }

  const steps = can(session, 'projects:update') ? statusSteps(project.status) : []
  const buttonClass = 'h-11 rounded-xl px-4 text-[15px] has-[>svg]:px-4'

  return (
    <>
      <header className="mb-6">
        <h1 className="text-[28px] font-bold tracking-tight text-balance">{project.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
          <StatusBadge status={project.status} />
          <span className="flex items-center gap-1.5 tabular-nums">
            <CalendarDays aria-hidden="true" className="size-4" />
            {formatDate(project.startDate)} – {formatDate(project.endDate)}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {steps.map((step, index) => (
            <Button
              className={cn(
                buttonClass,
                index === 0 && step.to !== 'cancelled' ? 'shadow-md shadow-primary/30' : 'shadow-sm'
              )}
              key={step.to}
              onClick={() => notify('Cambiar el status se prototipa en el paso 3 (#28).')}
              variant={index === 0 && step.to !== 'cancelled' ? 'default' : 'outline'}
            >
              <step.icon aria-hidden="true" />
              {step.label}
            </Button>
          ))}
          {can(session, 'projects:update') && (
            <Button
              className={cn(buttonClass, 'shadow-sm')}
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
                <Button aria-label="Más acciones" className="size-11 rounded-xl" variant="ghost">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl">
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

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold">Datos del proyecto</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 tabular-nums">
            <Fact label="Cliente">
              <ClientName name={project.client.name} />
            </Fact>
            <Fact label="Dirección">{project.address}</Fact>
            <Fact label="Inicio">{formatDate(project.startDate)}</Fact>
            <Fact label="Fin">{formatDate(project.endDate)}</Fact>
            <div className="col-span-2">
              <Fact label="Descripción">
                <span className="leading-relaxed">{project.description ?? '—'}</span>
              </Fact>
            </div>
          </dl>
        </section>
        <section className="self-start rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold">Registro</h2>
          <dl className="space-y-5 tabular-nums">
            <Fact label="Creado por">{project.createdBy.name}</Fact>
            <Fact label="Creado el">{formatDate(project.createdAt)}</Fact>
            <Fact label="Última edición">{formatDate(project.updatedAt)}</Fact>
          </dl>
        </section>
      </div>
    </>
  )
}

// PROTOTYPE (#26). Variant A: labelled sidebar, full-width table, detail as its own page.
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  MoreHorizontal,
  Pencil,
  Plus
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
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider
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

import { formatDate, MODULE_ICONS, MODULE_LABELS, statusSteps } from './format'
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
  StatusBadge,
  StatusFilter
} from './parts'
import { can, type SortField, useProject, useProjectList, useProto, visibleModules } from './store'

export function VariantA() {
  const { session, route, navigate } = useProto()
  const inProjects = route.module === 'projects' && can(session, 'projects:read')

  return (
    <SidebarProvider
      className="h-svh min-h-0"
      style={{ '--sidebar-width': '13.5rem' } as CSSProperties}
    >
      <Sidebar className="border-r" collapsible="none">
        <SidebarHeader className="px-4 py-4 text-sm font-semibold tracking-wide">
          GBM Core
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              {visibleModules(session).map((module) => {
                const Icon = MODULE_ICONS[module]

                return (
                  <SidebarMenuItem key={module}>
                    <SidebarMenuButton
                      aria-current={route.module === module ? 'page' : undefined}
                      className="h-9 cursor-pointer data-[active=true]:text-link"
                      isActive={route.module === module}
                      onClick={() => navigate({ module, projectId: null })}
                    >
                      <Icon aria-hidden="true" />
                      <span>{MODULE_LABELS[module]}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="border-t">
          <AccountMenu
            side="top"
            trigger={
              <button
                className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-left hover:bg-accent"
                type="button"
              >
                <Initials name={session.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{session.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {session.isAdmin ? 'Administrador principal' : session.role.name}
                  </span>
                </span>
              </button>
            }
          />
        </SidebarFooter>
      </Sidebar>

      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 pt-6 pb-24">
          {!inProjects ? <OtherScreen /> : route.projectId ? <Detail /> : <List />}
        </div>
      </main>
    </SidebarProvider>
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
      className={className}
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
        <div className="flex h-14 items-center gap-6 px-3" key={index}>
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
  const { session, list, setList, navigate, notify } = useProto()
  const query = useProjectList()
  const hasRows = !query.error && (query.data?.total ?? 0) > 0

  return (
    <>
      <header className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-[22px] font-semibold">Proyectos</h1>
        {can(session, 'projects:create') && (
          <Button onClick={() => notify('Crear proyectos se prototipa en el paso 3 (#28).')}>
            <Plus aria-hidden="true" />
            Nuevo proyecto
          </Button>
        )}
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput className="min-w-56 flex-1" />
        <StatusFilter className="w-44" />
        <ClientFilter className="w-52" />
        {list.sortBy !== 'createdAt' && (
          <Button
            onClick={() => setList({ sortBy: 'createdAt', sortDirection: 'desc' })}
            variant="ghost"
          >
            Ver más nuevos primero
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <SortableHead className="px-3" field="name">
                Nombre
              </SortableHead>
              <TableHead className="w-32 xl:w-48">Cliente</TableHead>
              <SortableHead className="w-28" field="status">
                Status
              </SortableHead>
              <SortableHead className="w-26" field="startDate">
                Inicio
              </SortableHead>
              <TableHead className="w-26">Fin</TableHead>
            </TableRow>
          </TableHeader>
          {hasRows && (
            <TableBody className={query.loading ? 'opacity-60' : undefined}>
              {query.data?.items.map((project) => (
                <TableRow
                  className="cursor-pointer"
                  key={project.id}
                  onClick={() => navigate({ projectId: project.id })}
                >
                  <TableCell className="px-3">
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
                  <TableCell className="tabular-nums">{formatDate(project.startDate)}</TableCell>
                  <TableCell className="tabular-nums">{formatDate(project.endDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          )}
        </Table>
        <ListFallback filtered={query.filtered} query={query} skeleton={<TableSkeleton />} />
      </div>

      {hasRows && query.data && (
        <div className="mt-3">
          <Pager data={query.data} />
        </div>
      )}
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  )
}

function Detail() {
  const { session, route, navigate, notify } = useProto()
  const { data: project, error, retry } = useProject(route.projectId)
  const back = () => navigate({ projectId: null })

  if (error && error.code !== 'forbidden') {
    return error.code === 'not_found' ? (
      <NotFoundMessage back={back} />
    ) : (
      <ErrorMessage error={error} retry={retry} />
    )
  }

  const steps = project && can(session, 'projects:update') ? statusSteps(project.status) : []

  return (
    <>
      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button className="flex cursor-pointer items-center gap-1" onClick={back}>
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                Proyectos
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{project?.name ?? 'Cargando…'}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {!project ? (
        <div aria-busy="true" aria-label="Cargando proyecto" className="space-y-4" role="status">
          <Skeleton className="h-8 w-80" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <>
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="text-[22px] font-semibold">{project.name}</h1>
              <StatusBadge status={project.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {steps.map((step, index) => (
                <Button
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

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section className="rounded-lg border bg-card p-5">
              <h2 className="mb-4 font-medium">Datos del proyecto</h2>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <Fact label="Cliente">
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
            <section className="self-start rounded-lg border bg-card p-5">
              <h2 className="mb-4 font-medium">Registro</h2>
              <dl className="space-y-4">
                <Fact label="Creado por">{project.createdBy.name}</Fact>
                <Fact label="Creado el">{formatDate(project.createdAt)}</Fact>
                <Fact label="Última edición">{formatDate(project.updatedAt)}</Fact>
              </dl>
            </section>
          </div>
        </>
      )}
    </>
  )
}

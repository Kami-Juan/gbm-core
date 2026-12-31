// PROTOTYPE (#28): the create and edit forms of a Project, with the Client picker that can
// create a Client by name. Throwaway.
import type { ClientSummary } from '@shared/contracts/clients.contract'
import type { Err } from '@shared/contracts/common.contract'
import type { CreateProjectInput, ProjectDetail } from '@shared/contracts/projects.contract'
import { Check, ChevronsUpDown, Loader2, Plus } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

import { ErrorMessage, InlineAlert, NotFoundMessage, StatusBadge } from './parts'
import { FIELD_CLASS, ReferenceLine } from './password-form'
import { can, isSessionError, useClientOptions, useProject, useProto } from './store'

type FieldErrors = Record<string, string[] | undefined>

function fieldErrors(error: Err['error']): FieldErrors {
  if (error.code !== 'validation_error') {
    return {}
  }

  return (error.details as { fields?: FieldErrors } | undefined)?.fields ?? {}
}

// A label, the control and what is wrong with it, wired together for screen readers.
function Field({
  label,
  hint,
  error,
  children
}: {
  label: string
  hint?: string
  error?: string
  children: (props: {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': true | undefined
  }) => ReactNode
}) {
  const id = useId()
  const note = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="space-y-2">
      <Label className="text-[15px]" htmlFor={id}>
        {label}
        {hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}
      </Label>
      {children({ id, 'aria-describedby': note, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p className="text-sm text-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

type Values = {
  name: string
  clientId: string
  clientName: string
  address: string
  startDate: string
  endDate: string
  description: string
  status: 'draft' | 'active'
}

const EMPTY: Values = {
  name: '',
  clientId: '',
  clientName: '',
  address: '',
  startDate: '',
  endDate: '',
  description: '',
  status: 'draft'
}

function valuesOf(project: ProjectDetail): Values {
  return {
    name: project.name,
    clientId: project.client.id,
    clientName: project.client.name,
    address: project.address,
    startDate: project.startDate ?? '',
    endDate: project.endDate ?? '',
    description: project.description ?? '',
    status: 'draft'
  }
}

// An editor sends only what changed.
const EDITABLE = ['name', 'clientId', 'address', 'startDate', 'endDate', 'description'] as const

function changedFields(initial: Values, current: Values) {
  return Object.fromEntries(
    EDITABLE.filter((field) => initial[field] !== current[field]).map((field) => [
      field,
      current[field]
    ])
  ) as Partial<Pick<Values, (typeof EDITABLE)[number]>>
}

export function ProjectForm() {
  const { route, navigate } = useProto()
  const editing = route.form === 'edit'
  // An editor always loads fresh data; a new form has none to load.
  const query = useProject(editing ? route.projectId : null)

  if (!editing) {
    return <FormBody initial={EMPTY} project={null} />
  }

  if (query.error && !isSessionError(query.error)) {
    return query.error.code === 'not_found' ? (
      <NotFoundMessage back={() => navigate({ projectId: null })} />
    ) : (
      <ErrorMessage error={query.error} retry={query.retry} />
    )
  }

  if (!query.data) {
    return (
      <div aria-busy="true" aria-label="Cargando proyecto" className="space-y-4" role="status">
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-96 w-full max-w-3xl rounded-2xl" />
      </div>
    )
  }

  return <FormBody initial={valuesOf(query.data)} project={query.data} />
}

function FormBody({ initial, project }: { initial: Values; project: ProjectDetail | null }) {
  const { api, navigate, notify, setDirty, onSessionError } = useProto()
  const [values, setValues] = useState(initial)
  const [fields, setFields] = useState<FieldErrors>({})
  const [failure, setFailure] = useState<Err['error'] | null>(null)
  const [gone, setGone] = useState(false)
  const [pending, setPending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const changes = changedFields(initial, values)
  const dirty = project
    ? Object.keys(changes).length > 0
    : JSON.stringify(values) !== JSON.stringify(EMPTY)

  useEffect(() => {
    setDirty(dirty)
  }, [dirty, setDirty])

  // Leaving the form, however it happens, leaves nothing to guard.
  useEffect(() => () => setDirty(false), [setDirty])

  function set<K extends keyof Values>(field: K, value: Values[K]) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function focusFirst(invalid: FieldErrors) {
    const order = ['name', 'clientId', 'address', 'startDate', 'endDate', 'description']
    const first = order.find((field) => invalid[field])

    ;(formRef.current?.elements.namedItem(first ?? '') as HTMLElement | null)?.focus()
  }

  async function submit() {
    setPending(true)
    setFailure(null)
    setFields({})

    const result = project
      ? await api.projects.update({ id: project.id, ...changes })
      : await api.projects.create({
          name: values.name,
          clientId: values.clientId,
          address: values.address,
          status: values.status,
          startDate: values.startDate,
          endDate: values.endDate,
          description: values.description
        } satisfies CreateProjectInput)

    setPending(false)

    if (result.ok) {
      // The form is saved: nothing to ask when it closes.
      setDirty(false)
      notify(project ? 'Cambios guardados.' : 'Proyecto creado.')
      navigate(project ? { form: null } : { projectId: result.data.id, form: null })

      return
    }

    const { error } = result
    const invalid = fieldErrors(error)

    if (isSessionError(error)) {
      onSessionError(error)
    } else if (error.code === 'not_found') {
      // Archived by someone else while this form was open.
      setDirty(false)
      setGone(true)
    } else if (Object.keys(invalid).length > 0) {
      // The data stays; the cursor goes to the first field that needs a change.
      setFields(invalid)
      focusFirst(invalid)
    } else {
      setFailure(error)
    }
  }

  function cancel() {
    navigate(project ? { form: null } : { projectId: null })
  }

  if (gone) {
    return (
      <NotFoundMessage back={() => navigate({ projectId: null })}>
        Alguien lo archivó mientras lo editabas. Tus cambios no se guardaron.
      </NotFoundMessage>
    )
  }

  const submitLabel = project ? 'Guardar cambios' : 'Crear proyecto'

  return (
    <>
      <header className="mb-6">
        <h1 className="text-[28px] font-bold tracking-tight">
          {project ? 'Editar proyecto' : 'Nuevo proyecto'}
        </h1>
        {project && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge status={project.status} />
            El status se cambia desde el detalle del proyecto.
          </p>
        )}
      </header>

      <form
        className="max-w-3xl space-y-6 rounded-2xl border bg-card p-6 shadow-sm"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        ref={formRef}
      >
        {failure && (
          <InlineAlert tone="error" title="No se pudo guardar">
            <p>{failure.message}</p>
            <ReferenceLine error={failure} />
          </InlineAlert>
        )}

        <Field error={fields.name?.[0]} label="Nombre">
          {(props) => (
            <Input
              {...props}
              autoComplete="off"
              autoFocus={!project}
              className={FIELD_CLASS}
              name="name"
              onChange={(event) => set('name', event.target.value)}
              value={values.name}
            />
          )}
        </Field>

        <Field
          // The contract's own message for an empty id is not for people.
          error={fields.clientId ? 'Elige un cliente.' : undefined}
          label="Cliente"
        >
          {(props) => (
            <ClientPicker
              {...props}
              onChange={(client) => {
                setValues((current) => ({
                  ...current,
                  clientId: client.id,
                  clientName: client.name
                }))
                setFields((current) => ({ ...current, clientId: undefined }))
              }}
              selected={values.clientId ? { id: values.clientId, name: values.clientName } : null}
            />
          )}
        </Field>

        <Field error={fields.address?.[0]} label="Dirección">
          {(props) => (
            <Input
              {...props}
              autoComplete="off"
              className={FIELD_CLASS}
              name="address"
              onChange={(event) => set('address', event.target.value)}
              value={values.address}
            />
          )}
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field error={fields.startDate?.[0]} hint="opcional" label="Inicio">
            {(props) => (
              <Input
                {...props}
                className={cn(FIELD_CLASS, 'tabular-nums')}
                name="startDate"
                onChange={(event) => set('startDate', event.target.value)}
                type="date"
                value={values.startDate}
              />
            )}
          </Field>
          <Field error={fields.endDate?.[0]} hint="opcional" label="Fin">
            {(props) => (
              <Input
                {...props}
                className={cn(FIELD_CLASS, 'tabular-nums')}
                name="endDate"
                onChange={(event) => set('endDate', event.target.value)}
                type="date"
                value={values.endDate}
              />
            )}
          </Field>
        </div>

        <Field error={fields.description?.[0]} hint="opcional" label="Descripción">
          {(props) => (
            <Textarea
              {...props}
              className="min-h-28 rounded-xl px-3.5 py-2.5 text-[15px]"
              name="description"
              onChange={(event) => set('description', event.target.value)}
              value={values.description}
            />
          )}
        </Field>

        {!project && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[15px] leading-none font-medium">Empieza como</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['draft', 'Borrador', 'Todavía se está preparando.'],
                  ['active', 'Activo', 'Ya está en marcha.']
                ] as const
              ).map(([status, label, text]) => (
                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
                    values.status === status ? 'border-primary/50 bg-primary/10' : 'hover:bg-accent'
                  )}
                  key={status}
                >
                  <input
                    checked={values.status === status}
                    className="mt-1 accent-primary"
                    name="status"
                    onChange={() => set('status', status)}
                    type="radio"
                    value={status}
                  />
                  <span>
                    <span className="block text-[15px] font-semibold">{label}</span>
                    <span className="block text-sm text-muted-foreground">{text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="flex items-center justify-end gap-3 border-t pt-5">
          <Button
            className="h-12 rounded-2xl px-5 text-base"
            disabled={pending}
            onClick={cancel}
            type="button"
            variant="outline"
          >
            Cancelar
          </Button>
          <Button
            className="h-12 rounded-2xl px-6 text-base font-semibold shadow-lg shadow-primary/30"
            // An editor with nothing changed has nothing to send.
            disabled={pending || (project !== null && !dirty)}
            type="submit"
          >
            {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
            {pending
              ? 'Guardando…'
              : failure?.code === 'internal_error'
                ? 'Reintentar'
                : submitLabel}
          </Button>
        </div>
      </form>
    </>
  )
}

function ClientPicker({
  selected,
  onChange,
  ...aria
}: {
  id: string
  'aria-describedby': string | undefined
  'aria-invalid': true | undefined
  selected: { id: string; name: string } | null
  onChange: (client: { id: string; name: string }) => void
}) {
  const { session, notify } = useProto()
  const clients = useClientOptions()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState<string | null>(null)

  const needle = search.trim().toLowerCase()
  const items = (clients.data?.items ?? []).filter((client) =>
    client.name.toLowerCase().includes(needle)
  )

  return (
    <>
      <Popover
        onOpenChange={(next) => {
          setOpen(next)
          setSearch('')
        }}
        open={open}
      >
        <PopoverTrigger asChild>
          <button
            {...aria}
            aria-expanded={open}
            className={cn(
              FIELD_CLASS,
              'flex w-full cursor-pointer items-center justify-between gap-2 border border-input bg-transparent text-left outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-error aria-invalid:ring-error/20'
            )}
            name="clientId"
            type="button"
          >
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {selected?.name ?? 'Elige un cliente'}
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) rounded-2xl p-2">
          <Input
            aria-label="Buscar cliente"
            autoFocus
            className="h-10 rounded-xl px-3.5 text-[15px]"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar cliente"
            value={search}
          />
          <div className="mt-2 max-h-56 overflow-y-auto">
            <ClientOptions
              items={items}
              onPick={(client) => {
                onChange(client)
                setOpen(false)
              }}
              query={clients}
              searching={needle !== ''}
              selectedId={selected?.id}
            />
          </div>
          {can(session, 'clients:create') && (
            <button
              className="mt-2 flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl border-t px-3 pt-0.5 text-[15px] font-medium text-link hover:bg-accent"
              onClick={() => {
                setOpen(false)
                setCreating(search.trim())
              }}
              type="button"
            >
              <Plus aria-hidden="true" className="size-4" />
              <span className="truncate">
                {search.trim() ? `Crear cliente «${search.trim()}»` : 'Crear cliente'}
              </span>
            </button>
          )}
        </PopoverContent>
      </Popover>

      <NewClientDialog
        initialName={creating ?? ''}
        onClose={() => setCreating(null)}
        onCreated={(client) => {
          setCreating(null)
          clients.retry()
          onChange(client)
          notify('Cliente creado.')
        }}
        open={creating !== null}
      />
    </>
  )
}

function ClientOptions({
  query,
  items,
  searching,
  selectedId,
  onPick
}: {
  query: ReturnType<typeof useClientOptions>
  items: ClientSummary[]
  searching: boolean
  selectedId: string | undefined
  onPick: (client: ClientSummary) => void
}) {
  if (query.error) {
    return (
      <div className="space-y-2 px-3 py-4 text-center text-sm" role="alert">
        <p className="text-muted-foreground">No se pudieron cargar los clientes.</p>
        <Button onClick={query.retry} size="sm" variant="outline">
          Reintentar
        </Button>
      </div>
    )
  }

  if (!query.data) {
    return (
      <div aria-busy="true" aria-label="Cargando clientes" className="space-y-2 p-2" role="status">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-4/5" />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <p className="px-3 py-4 text-center text-sm text-muted-foreground" role="status">
        {searching ? 'Ningún cliente coincide.' : 'Todavía no hay clientes.'}
      </p>
    )
  }

  return (
    <ul>
      {items.map((client) => (
        <li key={client.id}>
          <button
            className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-left text-[15px] hover:bg-accent"
            onClick={() => onPick(client)}
            type="button"
          >
            <span className="truncate">{client.name}</span>
            {client.id === selectedId && (
              <Check aria-label="Elegido" className="size-4 shrink-0 text-link" />
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

// Only the name: the rest of a Client is filled in from the Clients screen.
function NewClientDialog({
  open,
  initialName,
  onClose,
  onCreated
}: {
  open: boolean
  initialName: string
  onClose: () => void
  onCreated: (client: { id: string; name: string }) => void
}) {
  // A fresh dialog each time it opens, starting from what was typed in the picker.
  return (
    <Dialog onOpenChange={(next) => !next && onClose()} open={open}>
      <DialogContent className="max-w-md rounded-2xl p-7">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Nuevo cliente</DialogTitle>
          <DialogDescription>
            Solo el nombre. Los datos de contacto se completan después, en Clientes.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <NewClientForm initialName={initialName} onClose={onClose} onCreated={onCreated} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function NewClientForm({
  initialName,
  onClose,
  onCreated
}: {
  initialName: string
  onClose: () => void
  onCreated: (client: { id: string; name: string }) => void
}) {
  const { api, onSessionError } = useProto()
  const [name, setName] = useState(initialName)
  const [nameError, setNameError] = useState<string | undefined>()
  const [failure, setFailure] = useState<Err['error'] | null>(null)
  const [pending, setPending] = useState(false)

  async function submit() {
    setPending(true)
    setFailure(null)
    setNameError(undefined)

    const result = await api.clients.create({ name })

    setPending(false)

    if (result.ok) {
      onCreated(result.data)

      return
    }

    const { error } = result

    if (isSessionError(error)) {
      onClose()
      onSessionError(error)
    } else if (error.code === 'validation_error' && fieldErrors(error).name) {
      setNameError(fieldErrors(error).name?.[0])
    } else if (error.reason === 'duplicate_client_name') {
      // A conflict of name is about the field, not the form.
      setNameError(error.message)
    } else {
      setFailure(error)
    }
  }

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // This form sits inside the Project form in React's tree: its submit must stop here.
        event.stopPropagation()
        void submit()
      }}
    >
      {failure && (
        <InlineAlert tone="error" title="No se pudo crear el cliente">
          <p>{failure.message}</p>
          <ReferenceLine error={failure} />
        </InlineAlert>
      )}
      <Field error={nameError} label="Nombre del cliente">
        {(props) => (
          <Input
            {...props}
            autoComplete="off"
            autoFocus
            className={FIELD_CLASS}
            name="clientName"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        )}
      </Field>
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          className="h-12 rounded-2xl px-5 text-base"
          disabled={pending}
          onClick={onClose}
          type="button"
          variant="outline"
        >
          Cancelar
        </Button>
        <Button
          className="h-12 rounded-2xl px-6 text-base font-semibold shadow-lg shadow-primary/30"
          disabled={pending}
          type="submit"
        >
          {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
          {pending
            ? 'Creando…'
            : failure?.code === 'internal_error'
              ? 'Reintentar'
              : 'Crear cliente'}
        </Button>
      </div>
    </form>
  )
}

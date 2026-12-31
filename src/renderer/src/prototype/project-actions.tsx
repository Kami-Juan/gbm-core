// PROTOTYPE (#28): the Project detail's actions: status steps, edit and archive, with the
// confirmations Completar, Cancelar and Archivar ask for. Throwaway.
import type { Err } from '@shared/contracts/common.contract'
import type { ProjectDetail } from '@shared/contracts/projects.contract'
import { Archive, Loader2, MoreHorizontal, Pencil } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

import { STATUS_LABELS, type StatusStep, statusSteps } from './format'
import { InlineAlert } from './parts'
import { ReferenceLine } from './password-form'
import { can, useProto } from './store'

const dialogButton = 'h-12 rounded-2xl px-5 text-base'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone,
  pending = false,
  failure = null,
  onConfirm,
  onCancel
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  tone: 'primary' | 'destructive'
  pending?: boolean
  failure?: Err['error'] | null
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog onOpenChange={(next) => !next && !pending && onCancel()} open={open}>
      <DialogContent className="max-w-md rounded-2xl p-7">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {failure && (
          <InlineAlert tone="error" title="No se pudo completar">
            <p>{failure.message}</p>
            <ReferenceLine error={failure} />
          </InlineAlert>
        )}
        <DialogFooter className="gap-2 sm:items-center">
          <Button
            className={dialogButton}
            disabled={pending}
            onClick={onCancel}
            type="button"
            variant="outline"
          >
            {cancelLabel}
          </Button>
          <Button
            className={cn(dialogButton, 'font-semibold')}
            disabled={pending}
            onClick={onConfirm}
            type="button"
            variant={tone === 'destructive' ? 'destructive' : 'default'}
          >
            {pending && <Loader2 aria-hidden="true" className="animate-spin" />}
            {failure?.code === 'internal_error' ? 'Reintentar' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Confirming = { kind: 'status'; step: StatusStep } | { kind: 'archive' }

// Completed and cancelled are final, so only they ask.
function asksFirst(step: StatusStep): boolean {
  return step.to === 'completed' || step.to === 'cancelled'
}

export function ProjectActions({
  project,
  refresh
}: {
  project: ProjectDetail
  // Reads the Project again, e.g. after a change of status.
  refresh: () => void
}) {
  const { api, session, navigate, notify, onSessionError } = useProto()
  const [confirming, setConfirming] = useState<Confirming | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<Err['error'] | null>(null)

  const canUpdate = can(session, 'projects:update')
  const steps = canUpdate ? statusSteps(project.status) : []
  const buttonClass = 'h-11 rounded-xl px-4 text-[15px] has-[>svg]:px-4'

  function close() {
    setConfirming(null)
    setFailure(null)
  }

  async function run(action: Confirming) {
    setPending(true)
    setFailure(null)

    const result =
      action.kind === 'archive'
        ? await api.projects.delete({ id: project.id })
        : await api.projects.update({ id: project.id, status: action.step.to })

    setPending(false)

    if (result.ok) {
      close()

      if (action.kind === 'archive') {
        navigate({ projectId: null })
        notify('Proyecto archivado.')
      } else {
        notify(`Status cambiado a ${STATUS_LABELS[action.step.to]}.`)
        refresh()
      }

      return
    }

    const { error } = result

    if (error.code === 'unauthorized' || error.code === 'forbidden') {
      close()
      onSessionError(error)
    } else if (error.code === 'not_found') {
      // Someone archived it: reading it again shows "Ya no está disponible".
      close()
      refresh()
    } else {
      setFailure(error)

      // The Project is not what the screen showed: show it as it is now.
      if (error.code === 'conflict') {
        refresh()
      }
    }
  }

  function choose(action: Confirming) {
    if (action.kind === 'status' && !asksFirst(action.step)) {
      void run(action)
    } else {
      setConfirming(action)
    }
  }

  // Only the steps that ask have a dialog to show a failure in.
  const showsInDialog = confirming !== null

  return (
    <>
      {failure && !showsInDialog && (
        <div className="mb-3 max-w-xl">
          <InlineAlert tone="error" title="No se pudo cambiar el status">
            <p>{failure.message}</p>
            <ReferenceLine error={failure} />
          </InlineAlert>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        {steps.map((step, index) => (
          <Button
            className={cn(
              buttonClass,
              index === 0 && step.to !== 'cancelled' ? 'shadow-md shadow-primary/30' : 'shadow-sm'
            )}
            disabled={pending}
            key={step.to}
            onClick={() => choose({ kind: 'status', step })}
            variant={index === 0 && step.to !== 'cancelled' ? 'default' : 'outline'}
          >
            {pending && !showsInDialog ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <step.icon aria-hidden="true" />
            )}
            {step.label}
          </Button>
        ))}
        {canUpdate && (
          <Button
            className={cn(buttonClass, 'shadow-sm')}
            disabled={pending}
            onClick={() => navigate({ form: 'edit' })}
            variant="outline"
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        )}
        {can(session, 'projects:delete') && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label="Más acciones"
                className="size-11 rounded-xl"
                disabled={pending}
                variant="ghost"
              >
                <MoreHorizontal aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-xl">
              <DropdownMenuItem
                className="text-error focus:text-error"
                onSelect={() => choose({ kind: 'archive' })}
              >
                <Archive aria-hidden="true" className="text-error" />
                Archivar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <ConfirmDialog
        cancelLabel={confirming?.kind === 'archive' ? 'Cancelar' : 'Volver'}
        confirmLabel={
          confirming?.kind === 'archive' ? 'Archivar proyecto' : (confirming?.step.label ?? '')
        }
        description={
          confirming?.kind === 'archive'
            ? 'Dejará de aparecer en la aplicación y no se podrá deshacer desde ella.'
            : 'El status ya no podrá cambiar. Seguirás pudiendo editar los demás datos.'
        }
        failure={failure}
        onCancel={close}
        onConfirm={() => confirming && void run(confirming)}
        open={confirming !== null}
        pending={pending}
        title={
          confirming?.kind === 'archive'
            ? `¿Archivar «${project.name}»?`
            : confirming?.step.to === 'completed'
              ? `¿Completar «${project.name}»?`
              : `¿Cancelar «${project.name}»?`
        }
        tone={
          confirming?.kind === 'status' && confirming.step.to === 'completed'
            ? 'primary'
            : 'destructive'
        }
      />
    </>
  )
}

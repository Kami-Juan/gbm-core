// PROTOTYPE (#26). Throwaway.
import type { ProjectStatus } from '@shared/contracts/projects.contract'
import {
  Building2,
  Check,
  FolderKanban,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Users,
  X
} from 'lucide-react'

import { NEXT_STATUSES } from './fake-api'
import type { ModuleId } from './store'

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: 'Borrador',
  active: 'Activo',
  on_hold: 'En pausa',
  completed: 'Completado',
  cancelled: 'Cancelado'
}

export const MODULE_LABELS: Record<ModuleId, string> = {
  projects: 'Proyectos',
  clients: 'Clientes',
  users: 'Usuarios',
  roles: 'Roles'
}

export const MODULE_ICONS: Record<ModuleId, typeof Users> = {
  projects: FolderKanban,
  clients: Building2,
  users: Users,
  roles: ShieldCheck
}

export const VARIANTS = {
  A: 'Marco azul y página',
  B: 'Lista y detalle a la vista',
  C: 'Barra superior y panel'
} as const

export type VariantId = keyof typeof VARIANTS

// Variant A only: the content sheet inside the navy frame.
export const TONES = { light: 'Contenido claro', dark: 'Contenido oscuro' } as const

export type ToneId = keyof typeof TONES

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric'
})

// Takes `YYYY-MM-DD` or a timestamp. A bare date is read as local, not UTC.
export function formatDate(value: string | null): string {
  if (!value) {
    return '—'
  }

  return dateFormat.format(new Date(value.length === 10 ? `${value}T00:00:00` : value))
}

export type StatusStep = {
  to: ProjectStatus
  label: string
  icon: typeof Play
}

// Only the valid steps of the life cycle, forward ones first.
export function statusSteps(from: ProjectStatus): StatusStep[] {
  return NEXT_STATUSES[from].map((to) => {
    if (to === 'cancelled') {
      return { to, label: 'Cancelar proyecto', icon: X }
    }

    if (to === 'on_hold') {
      return { to, label: 'Pausar', icon: Pause }
    }

    if (to === 'completed') {
      return { to, label: 'Completar', icon: Check }
    }

    return from === 'on_hold'
      ? { to, label: 'Reanudar', icon: RotateCcw }
      : { to, label: 'Activar', icon: Play }
  })
}

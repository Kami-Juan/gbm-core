// PROTOTYPE (#26, #27). Throwaway.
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

export const THEMES = { light: 'Claro', dark: 'Oscuro' } as const

export type ThemeId = keyof typeof THEMES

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

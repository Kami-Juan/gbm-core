import { z } from 'zod'

import type { ErrorCode } from '../errors'

type Ok<T> = { ok: true; data: T }

export type Err = {
  ok: false
  error: {
    code: ErrorCode
    reason?: string
    message: string
    details?: unknown
    requestId?: string
  }
}

export type Envelope<T> = Ok<T> | Err

export const idSchema = z.string().min(1)

// Blank means none.
export const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .transform((value) => value || null)

// For an update of optional fields: at least one has to be given.
export function hasChanges({ id: _id, ...changes }: { id: string; [field: string]: unknown }) {
  return Object.values(changes).some((value) => value !== undefined)
}

export const NO_CHANGES_MESSAGE = 'Indica al menos un cambio.'

// The inputs every list takes; each module spreads them and adds its filters.
export function listQueryShape<const TSort extends readonly [string, ...string[]]>(
  sortFields: TSort,
  defaults: { sortBy: TSort[number]; sortDirection: 'asc' | 'desc' }
) {
  return {
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(100).default(20),
    search: z.string().max(100).optional(),
    sortBy: z.enum(sortFields).default(defaults.sortBy),
    sortDirection: z.enum(['asc', 'desc']).default(defaults.sortDirection)
  }
}

export type ListQuery<TSort extends string> = {
  page?: number
  pageSize?: number
  search?: string
  sortBy?: TSort
  sortDirection?: 'asc' | 'desc'
}

export type Paginated<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

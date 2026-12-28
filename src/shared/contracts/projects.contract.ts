import { z } from 'zod'

import {
  hasChanges,
  idSchema,
  listQueryShape,
  NO_CHANGES_MESSAGE,
  optionalText
} from './common.contract'

export const PROJECT_STATUSES = ['draft', 'active', 'on_hold', 'completed', 'cancelled'] as const

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe el nombre del proyecto.')
  .max(160, 'El nombre admite como máximo 160 caracteres.')

const addressSchema = z
  .string()
  .trim()
  .min(1, 'Escribe la dirección del proyecto.')
  .max(240, 'La dirección admite como máximo 240 caracteres.')

const INVALID_DATE_MESSAGE = 'Escribe una fecha válida (AAAA-MM-DD).'

// Blank means none.
const dateSchema = z
  .string()
  .trim()
  .transform((value) => value || null)
  .pipe(
    z.iso
      .date(INVALID_DATE_MESSAGE)
      // PostgreSQL has no year zero.
      .refine((value) => !value.startsWith('0000'), INVALID_DATE_MESSAGE)
      .nullable()
  )
  .or(z.null())

const optionalShape = {
  description: optionalText(2000, 'La descripción admite como máximo 2000 caracteres.').optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional()
}

export const projectIdInput = z.strictObject({ id: idSchema })

export type ProjectIdInput = z.infer<typeof projectIdInput>

export const createProjectInput = z.strictObject({
  name: nameSchema,
  clientId: idSchema,
  address: addressSchema,
  // A Project cannot start further along its life cycle.
  status: z.enum(['draft', 'active']).default('draft'),
  ...optionalShape
})

export type CreateProjectInput = z.input<typeof createProjectInput>

export type NewProject = z.infer<typeof createProjectInput>

export const updateProjectInput = z
  .strictObject({
    id: idSchema,
    name: nameSchema.optional(),
    clientId: idSchema.optional(),
    address: addressSchema.optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    ...optionalShape
  })
  .refine(hasChanges, NO_CHANGES_MESSAGE)

export type UpdateProjectInput = z.infer<typeof updateProjectInput>

export const listProjectsQuery = z.strictObject({
  ...listQueryShape(['name', 'status', 'startDate', 'createdAt'], {
    sortBy: 'createdAt',
    sortDirection: 'desc'
  }),
  clientId: idSchema.optional(),
  status: z.enum(PROJECT_STATUSES).optional()
})

export type ListProjectsQuery = z.infer<typeof listProjectsQuery>

/** What a caller sends: everything has a default. */
export type ListProjectsInput = z.input<typeof listProjectsQuery>

export type ProjectSummary = {
  id: string
  name: string
  client: { id: string; name: string }
  status: ProjectStatus
  startDate: string | null
  endDate: string | null
  createdAt: string
}

export type ProjectDetail = ProjectSummary & {
  address: string
  description: string | null
  createdBy: { id: string; name: string }
  updatedAt: string
}

import { z } from 'zod'

import { type Permission, PERMISSIONS } from '../permissions'
import { hasChanges, idSchema, listQueryShape, NO_CHANGES_MESSAGE } from './common.contract'

const nameSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres.')
  .max(40, 'El nombre admite como máximo 40 caracteres.')

// Blank means none.
const descriptionSchema = z
  .string()
  .trim()
  .max(200, 'La descripción admite como máximo 200 caracteres.')
  .nullable()
  .transform((value) => value || null)

const permissionsSchema = z
  .array(z.enum(PERMISSIONS, 'Ese permiso no existe.'))
  .refine((keys) => new Set(keys).size === keys.length, 'No repitas permisos.')

export const roleIdInput = z.strictObject({ id: idSchema })

export type RoleIdInput = z.infer<typeof roleIdInput>

export const createRoleInput = z.strictObject({
  name: nameSchema,
  description: descriptionSchema.optional(),
  permissions: permissionsSchema
})

export type CreateRoleInput = z.infer<typeof createRoleInput>

export const updateRoleInput = z
  .strictObject({
    id: idSchema,
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
    permissions: permissionsSchema.optional()
  })
  .refine(hasChanges, NO_CHANGES_MESSAGE)

export type UpdateRoleInput = z.infer<typeof updateRoleInput>

export const listRolesQuery = z.strictObject(
  listQueryShape(['name', 'createdAt'], { sortBy: 'name', sortDirection: 'asc' })
)

export type ListRolesQuery = z.infer<typeof listRolesQuery>

/** What a caller sends: everything has a default. */
export type ListRolesInput = z.input<typeof listRolesQuery>

export type RoleSummary = {
  id: string
  name: string
  description: string | null
  isSystem: boolean
  permissionCount: number
  userCount: number
  createdAt: string
}

export type RoleDetail = RoleSummary & {
  permissions: Permission[]
  updatedAt: string
}

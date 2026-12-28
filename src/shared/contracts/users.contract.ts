import { z } from 'zod'

import { USERNAME_PATTERN } from '../username'
import { passwordSchema } from './auth.contract'
import { listQueryShape } from './common.contract'

const usernameSchema = z
  .string()
  .toLowerCase()
  .regex(USERNAME_PATTERN, 'Usa de 3 a 30 caracteres: letras, números, punto o guion bajo.')

const nameSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres.')
  .max(80, 'El nombre admite como máximo 80 caracteres.')

const id = z.string().min(1)

export const userIdInput = z.strictObject({ id })

export type UserIdInput = z.infer<typeof userIdInput>

export const createUserInput = z.strictObject({
  username: usernameSchema,
  name: nameSchema,
  password: passwordSchema,
  roleId: id
})

export type CreateUserInput = z.infer<typeof createUserInput>

export const updateUserInput = z
  .strictObject({
    id,
    username: usernameSchema.optional(),
    name: nameSchema.optional(),
    roleId: id.optional()
  })
  .refine(
    ({ id: _id, ...changes }) => Object.values(changes).some((value) => value !== undefined),
    {
      message: 'Indica al menos un cambio.'
    }
  )

export type UpdateUserInput = z.infer<typeof updateUserInput>

export const resetPasswordInput = z.strictObject({ id, newPassword: passwordSchema })

export type ResetPasswordInput = z.infer<typeof resetPasswordInput>

export const listUsersQuery = z.strictObject({
  ...listQueryShape(['name', 'username', 'createdAt'], { sortBy: 'name', sortDirection: 'asc' }),
  isActive: z.boolean().optional(),
  roleId: id.optional()
})

export type ListUsersQuery = z.infer<typeof listUsersQuery>

/** What a caller sends: everything has a default. */
export type ListUsersInput = z.input<typeof listUsersQuery>

export type UserSummary = {
  id: string
  username: string
  name: string
  role: { id: string; name: string; isSystem: boolean }
  isActive: boolean
  createdAt: string
}

export type UserDetail = UserSummary & {
  roleId: string
  mustChangePassword: boolean
  updatedAt: string
}

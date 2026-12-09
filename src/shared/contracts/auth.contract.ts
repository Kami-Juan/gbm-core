import { z } from 'zod'

import type { Permission } from '../permissions'

// No format rules: a malformed credential is just a wrong one.
export const signInInput = z.strictObject({ username: z.string(), password: z.string() })

export type SignInInput = z.infer<typeof signInInput>

export const changePasswordInput = z
  .strictObject({
    currentPassword: z.string(),
    newPassword: z
      .string()
      .min(8, 'La contraseña debe tener al menos 8 caracteres.')
      .max(128, 'La contraseña admite como máximo 128 caracteres.')
  })
  .refine((input) => input.newPassword !== input.currentPassword, {
    path: ['newPassword'],
    message: 'La nueva contraseña debe ser distinta de la actual.'
  })

export type ChangePasswordInput = z.infer<typeof changePasswordInput>

// Everything the renderer learns about who is signed in. Never the token.
export type SessionUser = {
  id: string
  username: string
  name: string
  isAdmin: boolean
  role: { id: string; name: string; isSystem: boolean }
  permissions: Permission[]
  mustChangePassword: boolean
}

import { z } from 'zod'

import { hasChanges, idSchema, listQueryShape, NO_CHANGES_MESSAGE } from './common.contract'

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe el nombre del cliente.')
  .max(120, 'El nombre admite como máximo 120 caracteres.')

// Blank means none.
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .transform((value) => value || null)

const contactEmailSchema = z
  .string()
  .trim()
  .transform((value) => value || null)
  .pipe(z.email('Escribe un correo válido.').nullable())
  .or(z.null())

const contactShape = {
  contactName: optionalText(120, 'El contacto admite como máximo 120 caracteres.').optional(),
  contactEmail: contactEmailSchema.optional(),
  contactPhone: optionalText(30, 'El teléfono admite como máximo 30 caracteres.').optional(),
  notes: optionalText(1000, 'Las notas admiten como máximo 1000 caracteres.').optional()
}

export const clientIdInput = z.strictObject({ id: idSchema })

export type ClientIdInput = z.infer<typeof clientIdInput>

export const createClientInput = z.strictObject({ name: nameSchema, ...contactShape })

export type CreateClientInput = z.infer<typeof createClientInput>

export const updateClientInput = z
  .strictObject({ id: idSchema, name: nameSchema.optional(), ...contactShape })
  .refine(hasChanges, NO_CHANGES_MESSAGE)

export type UpdateClientInput = z.infer<typeof updateClientInput>

export const listClientsQuery = z.strictObject(
  listQueryShape(['name', 'contactName', 'createdAt'], { sortBy: 'name', sortDirection: 'asc' })
)

export type ListClientsQuery = z.infer<typeof listClientsQuery>

/** What a caller sends: everything has a default. */
export type ListClientsInput = z.input<typeof listClientsQuery>

export type ClientSummary = {
  id: string
  name: string
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  createdAt: string
  updatedAt: string
}

export type ClientDetail = ClientSummary & {
  notes: string | null
}

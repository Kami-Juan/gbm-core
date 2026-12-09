import type { Permission } from '@shared/permissions'

export const ADMIN_ROLE = {
  name: 'Admin',
  description: 'Rol de sistema con acceso total.'
}

export const USER_ROLE: { name: string; description: string; permissions: Permission[] } = {
  name: 'User',
  description: 'Consulta de clientes y proyectos.',
  permissions: ['clients:read', 'projects:read']
}

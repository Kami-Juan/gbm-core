/** @public The code-owned Permission catalog (ADR 0003). `delete` means archive. */
export const PERMISSIONS = [
  'clients:read',
  'clients:create',
  'clients:update',
  'clients:delete',
  'projects:read',
  'projects:create',
  'projects:update',
  'projects:delete'
] as const

export type Permission = (typeof PERMISSIONS)[number]

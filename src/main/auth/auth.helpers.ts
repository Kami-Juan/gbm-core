import type { SessionUser } from '@shared/contracts/auth.contract'

import type { DbClient } from '../db/client'
import type { Auth } from './auth'
import { findRoleAccess } from './auth.queries'

export function authHeaders(token: string): Headers {
  return new Headers({ authorization: `Bearer ${token}` })
}

// Null when the token is unknown, revoked or expired. Reading it also renews it.
export async function resolveSession(
  auth: Auth,
  db: DbClient,
  token: string
): Promise<SessionUser | null> {
  const found = await auth.api.getSession({ headers: authHeaders(token) })

  if (!found) {
    return null
  }

  const { id, username, name, role, roleId, mustChangePassword } = found.user
  const access = await findRoleAccess(db, roleId)

  // Built field by field, so nothing else of better-auth's user can leak.
  return {
    id,
    username: username as string,
    name,
    isAdmin: role === 'admin' && access.role.isSystem,
    role: access.role,
    permissions: access.permissions,
    mustChangePassword
  }
}

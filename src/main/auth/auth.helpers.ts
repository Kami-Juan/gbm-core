import type { SessionUser } from '@shared/contracts/auth.contract'
import { eq } from 'drizzle-orm'

import type { DbClient } from '../db/client'
import { user } from '../db/schema'
import type { Auth } from './auth'
import { findRoleAccess } from './auth.queries'

export function authHeaders(token: string): Headers {
  return new Headers({ authorization: `Bearer ${token}` })
}

// The one definition of the Seeded Admin (design §5.4).
export function isSeededAdmin(
  authRole: string | null | undefined,
  role: { isSystem: boolean }
): boolean {
  return authRole === 'admin' && role.isSystem
}

// A sign-in and whatever takes a User's sessions away queue on the User's row, so no
// session is created from a password or an active state that is being replaced.
export async function lockUserForSignIn(tx: DbClient, username: string): Promise<void> {
  await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username.toLowerCase()))
    .for('share')
}

export async function lockUserForRevocation(tx: DbClient, id: string): Promise<void> {
  await tx.select({ id: user.id }).from(user).where(eq(user.id, id)).for('update')
}

// Null when the token is unknown, revoked or expired, or its User is deactivated.
// Reading it also renews it.
export async function resolveSession(
  auth: Auth,
  db: DbClient,
  token: string
): Promise<SessionUser | null> {
  const found = await auth.api.getSession({ headers: authHeaders(token) })

  // better-auth checks the ban when it creates a session, not when it reads one.
  if (!found || found.user.banned) {
    return null
  }

  const { id, username, name, role, roleId, mustChangePassword } = found.user
  const access = await findRoleAccess(db, roleId)

  // Built field by field, so nothing else of better-auth's user can leak.
  return {
    id,
    username: username as string,
    name,
    isAdmin: isSeededAdmin(role, access.role),
    role: access.role,
    permissions: access.permissions,
    mustChangePassword
  }
}

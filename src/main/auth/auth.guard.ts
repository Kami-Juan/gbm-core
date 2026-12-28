import type { SessionUser } from '@shared/contracts/auth.contract'

import type { DbClient } from '../db/client'
import { AppError } from '../platform/errors'
import { procedure, type RequestContext } from '../platform/procedure'
import type { SessionStore } from '../platform/session-store'
import type { Auth } from './auth'
import { resolveSession } from './auth.helpers'

export type AuthDependencies = {
  auth: Auth
  db: DbClient
  sessionStore: SessionStore
}

export type AuthContext = RequestContext & {
  token: string
  user: SessionUser
}

export function createAuthGuards({ auth, db, sessionStore }: AuthDependencies) {
  // The stored session, if it is still valid; a dead token is forgotten.
  async function currentSession(): Promise<{ token: string; user: SessionUser } | null> {
    const token = await sessionStore.read()

    if (!token) {
      return null
    }

    const user = await resolveSession(auth, db, token)

    if (!user) {
      await sessionStore.clear()

      return null
    }

    return { token, user }
  }

  // Only for what a User with a pending password change may still do.
  async function requireAuthAllowingPendingPassword(context: RequestContext): Promise<AuthContext> {
    const session = await currentSession()

    if (!session) {
      throw new AppError('unauthorized', 'Inicia sesión para continuar.')
    }

    return { ...context, ...session }
  }

  // The default for every protected procedure.
  async function requireAuth(context: RequestContext): Promise<AuthContext> {
    const signedIn = await requireAuthAllowingPendingPassword(context)

    if (signedIn.user.mustChangePassword) {
      throw new AppError('forbidden', 'Debes cambiar tu contraseña para continuar.', {
        reason: 'password_change_required'
      })
    }

    return signedIn
  }

  // Starts every Seeded Admin procedure, so neither guard can be left out.
  const seededAdminProcedure = (channel: string) =>
    procedure(channel).use(requireAuth).use(requireSeededAdmin)

  return { currentSession, requireAuth, requireAuthAllowingPendingPassword, seededAdminProcedure }
}

// Runs after `requireAuth`. Users and Roles are never delegated (ADR 0003).
function requireSeededAdmin(context: AuthContext): AuthContext {
  if (!context.user.isAdmin) {
    throw new AppError('forbidden', 'No tienes permiso para esta operación.')
  }

  return context
}

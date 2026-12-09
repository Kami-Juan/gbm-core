import {
  changePasswordInput,
  type SessionUser,
  type SignInInput,
  signInInput
} from '@shared/contracts/auth.contract'
import { APIError } from 'better-auth/api'

import type { DbClient } from '../db/client'
import { AppError } from '../platform/errors'
import { type Procedure, procedure } from '../platform/procedure'
import type { SessionStore } from '../platform/session-store'
import type { Auth } from './auth'
import { createAuthGuards } from './auth.guard'
import { authHeaders, resolveSession } from './auth.helpers'

type Dependencies = {
  auth: Auth
  db: DbClient
  sessionStore: SessionStore
}

export function authProcedures(dependencies: Dependencies): Procedure[] {
  const { auth, db, sessionStore } = dependencies
  const { currentSession, requireAuthAllowingPendingPassword } = createAuthGuards(dependencies)

  const signIn = procedure('auth:sign-in')
    .input(signInInput)
    .handler(async ({ input }): Promise<SessionUser> => {
      const token = await createSessionToken(auth, input)
      const user = await resolveSession(auth, db, token)

      if (!user) {
        throw new Error('The session just created cannot be resolved')
      }

      await sessionStore.write(token)

      return user
    })

  const getSession = procedure('auth:get-session').handler(
    async (): Promise<SessionUser | null> => (await currentSession())?.user ?? null
  )

  const signOut = procedure('auth:sign-out')
    .use(requireAuthAllowingPendingPassword)
    .handler(async ({ ctx }): Promise<void> => {
      await auth.api.signOut({ headers: authHeaders(ctx.token) })
      await sessionStore.clear()
    })

  const changePassword = procedure('auth:change-password')
    .input(changePasswordInput)
    .use(requireAuthAllowingPendingPassword)
    .handler(async ({ input, ctx }): Promise<void> => {
      // Revoking every session replaces the current one too: keep its successor.
      const { token } = await auth.api
        .changePassword({
          headers: authHeaders(ctx.token),
          body: { ...input, revokeOtherSessions: true }
        })
        .catch(rejectWrongCurrentPassword)

      if (!token) {
        throw new Error('better-auth did not issue a new session')
      }

      await sessionStore.write(token)
      await auth.api.updateUser({
        headers: authHeaders(token),
        body: { mustChangePassword: false }
      })
    })

  return [signIn, getSession, signOut, changePassword]
}

// Unknown user, wrong password or deactivated User: the caller cannot tell which.
async function createSessionToken(auth: Auth, input: SignInInput): Promise<string> {
  try {
    return (await auth.api.signInUsername({ body: input })).token
  } catch (error) {
    if (error instanceof APIError && error.statusCode < 500) {
      throw new AppError('unauthorized', 'Usuario o contraseña incorrectos.', {
        reason: 'invalid_credentials'
      })
    }

    throw error
  }
}

function rejectWrongCurrentPassword(error: unknown): never {
  if (error instanceof APIError && error.body?.code === 'INVALID_PASSWORD') {
    throw new AppError('validation_error', 'La contraseña actual no es correcta.', {
      reason: 'invalid_credentials',
      details: { fields: { currentPassword: ['La contraseña actual no es correcta.'] } }
    })
  }

  throw error
}

import {
  changePasswordInput,
  type SessionUser,
  type SignInInput,
  signInInput
} from '@shared/contracts/auth.contract'
import { APIError } from 'better-auth/api'

import { AppError } from '../platform/errors'
import { type Procedure, procedure } from '../platform/procedure'
import { withTransaction } from '../platform/transaction'
import type { Auth, AuthFactory } from './auth'
import { type AuthDependencies, createAuthGuards } from './auth.guard'
import { authHeaders, lockUserForSignIn, resolveSession } from './auth.helpers'

export function authProcedures(dependencies: AuthDependencies, authFor: AuthFactory): Procedure[] {
  const { auth, db, sessionStore } = dependencies
  const { currentSession, requireAuthAllowingPendingPassword } = createAuthGuards(dependencies)

  const signIn = procedure('auth:sign-in')
    .input(signInInput)
    .handler(async ({ input }): Promise<SessionUser> => {
      const token = await withTransaction(db, async (tx) => {
        await lockUserForSignIn(tx, input.username)

        return createSessionToken(authFor(tx), input)
      })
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
      const headers = authHeaders(ctx.token)
      await auth.api.signOut({ headers })

      // better-auth swallows a failed delete: only forget a token that is really dead.
      if (await auth.api.getSession({ headers })) {
        throw new Error('The session was not revoked')
      }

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
    const message = 'La contraseña actual no es correcta.'

    throw new AppError('validation_error', message, {
      details: { fields: { currentPassword: [message] } }
    })
  }

  throw error
}

import { USERNAME_PATTERN } from '@shared/username'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin, bearer, username } from 'better-auth/plugins'

import type { DbClient } from '../db/client'
import * as schema from '../db/schema'
import { createId } from '../platform/ids'

const DAY_IN_SECONDS = 60 * 60 * 24

export type Auth = ReturnType<typeof createAuth>

// Runs in-process and is only called through `auth.api` (ADR 0002).
export function createAuth(db: DbClient, secret: string) {
  return betterAuth({
    secret,
    // Symbolic: nothing listens, and no mailer is ever configured.
    baseURL: 'http://localhost',
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128
    },
    user: {
      additionalFields: {
        roleId: { type: 'string', required: true },
        mustChangePassword: { type: 'boolean', required: true, defaultValue: false }
      }
    },
    session: { expiresIn: 7 * DAY_IN_SECONDS, updateAge: DAY_IN_SECONDS },
    plugins: [
      username({
        displayUsername: false,
        // Lowercase first, so `Admin` signs in as `admin`.
        validationOrder: { username: 'post-normalization' },
        usernameValidator: (value) => USERNAME_PATTERN.test(value)
      }),
      admin({ adminRoles: ['admin'], defaultRole: 'user' }),
      bearer()
    ],
    advanced: { database: { generateId: () => createId() }, useSecureCookies: false },
    // Failures reach the caller as errors, which the procedure router logs.
    logger: { disabled: true }
  })
}

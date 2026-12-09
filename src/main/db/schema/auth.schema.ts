// better-auth's tables (property names are its field names) plus our own columns.
import { sql } from 'drizzle-orm'
import { boolean, check, index, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'

import { timestamps, timestamptz } from './columns'
import { role } from './rbac.schema'

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    username: text('username').notNull().unique(),
    role: text('role').notNull().default('user'),
    banned: boolean('banned').notNull().default(false),
    banReason: text('ban_reason'),
    banExpires: timestamptz('ban_expires'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    roleId: text('role_id')
      .notNull()
      .references(() => role.id, { onDelete: 'restrict' }),
    ...timestamps
  },
  (table) => [
    check('user_username_lowercase', sql`${table.username} = lower(${table.username})`),
    index('user_role_id_index').on(table.roleId)
  ]
)

const userId = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' })

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: userId(),
    token: text('token').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    impersonatedBy: text('impersonated_by'),
    ...timestamps
  },
  (table) => [index('session_user_id_index').on(table.userId)]
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: userId(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamptz('access_token_expires_at'),
    refreshTokenExpiresAt: timestamptz('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    ...timestamps
  },
  (table) => [index('account_user_id_index').on(table.userId)]
)

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    ...timestamps
  },
  (table) => [index('verification_identifier_index').on(table.identifier)]
)

// The source of truth for "a username is never reused".
export const usernameHistory = pgTable(
  'username_history',
  {
    id: text('id').primaryKey(),
    userId: userId(),
    username: text('username').notNull(),
    createdAt: timestamps.createdAt
  },
  (table) => [
    uniqueIndex('username_history_username_lower_unique').on(sql`lower(${table.username})`),
    index('username_history_user_id_index').on(table.userId)
  ]
)

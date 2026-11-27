import { describe, expect, it } from 'vitest'

import { parseEnv } from './env'

describe('parseEnv', () => {
  it('falls back to the local development defaults', () => {
    const env = parseEnv({})

    expect(env.DATABASE_URL).toBe('postgresql://gbm:gbm@127.0.0.1:5433/gbm_core')
    expect(env.LOG_LEVEL).toBe('info')
  })

  it('keeps explicit values', () => {
    const env = parseEnv({
      DATABASE_URL: 'postgresql://user:secret@db.internal:5433/gbm_test',
      LOG_LEVEL: 'debug'
    })

    expect(env.DATABASE_URL).toBe('postgresql://user:secret@db.internal:5433/gbm_test')
    expect(env.LOG_LEVEL).toBe('debug')
  })

  it('accepts the auth and seed variables when present', () => {
    const env = parseEnv({
      BETTER_AUTH_SECRET: '0123456789abcdef0123456789abcdef',
      SEED_ADMIN_USERNAME: 'admin',
      SEED_ADMIN_PASSWORD: 'temporary-password',
      SEED_ADMIN_NAME: 'Administrador'
    })

    expect(env.BETTER_AUTH_SECRET).toHaveLength(32)
    expect(env.SEED_ADMIN_USERNAME).toBe('admin')
    expect(env.SEED_ADMIN_PASSWORD).toBe('temporary-password')
    expect(env.SEED_ADMIN_NAME).toBe('Administrador')
  })

  it('rejects a short BETTER_AUTH_SECRET', () => {
    expect(() => parseEnv({ BETTER_AUTH_SECRET: 'too-short' })).toThrow(/BETTER_AUTH_SECRET/)
  })

  it('rejects an invalid seed username', () => {
    expect(() => parseEnv({ SEED_ADMIN_USERNAME: 'Admin User' })).toThrow(/SEED_ADMIN_USERNAME/)
  })

  it('rejects a DATABASE_URL that is not PostgreSQL', () => {
    expect(() => parseEnv({ DATABASE_URL: 'mysql://localhost/gbm_core' })).toThrow(/DATABASE_URL/)
  })

  it('rejects an unknown LOG_LEVEL', () => {
    expect(() => parseEnv({ LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/)
  })
})

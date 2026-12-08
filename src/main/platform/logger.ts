import { pino } from 'pino'

import type { Env } from './env'

export function createLogger(env: Env) {
  return pino({
    name: 'gbm-core',
    level: env.LOG_LEVEL,
    redact: {
      censor: '[redacted]',
      paths: ['password', 'token', '*.password', '*.token', 'req.headers.authorization']
    }
  })
}

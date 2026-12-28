import type { BetterAuthOptions } from 'better-auth'
import type { Logger } from 'pino'

import { describeError } from '../platform/redaction'

// Only errors reach pino: below that, better-auth narrates ordinary failed sign-ins.
export function authLogger(logger: Logger): NonNullable<BetterAuthOptions['logger']> {
  return {
    level: 'error',
    log: (_level, message, ...args) => {
      const errors = args.filter((arg) => arg instanceof Error).map(describeError)

      logger.error({ errors }, `better-auth: ${message}`)
    }
  }
}

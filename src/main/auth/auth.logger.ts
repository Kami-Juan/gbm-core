import type { BetterAuthOptions } from 'better-auth'
import type { Logger } from 'pino'

// Only errors reach pino: below that, better-auth narrates ordinary failed sign-ins.
export function authLogger(logger: Logger): NonNullable<BetterAuthOptions['logger']> {
  return {
    level: 'error',
    log: (_level, message, ...args) => {
      const errors = args.filter((arg) => arg instanceof Error).map(describeRootCause)

      logger.error({ errors }, `better-auth: ${message}`)
    }
  }
}

// A failed query carries its parameters (tokens, hashes) in its message and fields,
// so only the underlying error is logged, and only these three properties of it.
function describeRootCause(error: Error) {
  let root = error

  while (root.cause instanceof Error) {
    root = root.cause
  }

  return {
    type: root.name,
    code: (root as { code?: unknown }).code,
    message: 'params' in root ? undefined : root.message
  }
}

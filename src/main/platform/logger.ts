import { type DestinationStream, pino } from 'pino'

import type { Env } from './env'
import { describeError, redactLine } from './redaction'

export function createLogger(
  { LOG_LEVEL }: Pick<Env, 'LOG_LEVEL'>,
  destination?: DestinationStream
) {
  return pino(
    {
      name: 'gbm-core',
      level: LOG_LEVEL,
      serializers: { err: describeError },
      hooks: {
        // Without a message, pino would copy the error's own into `msg`.
        logMethod(args, method) {
          const [first, message] = args as unknown[]
          const error = first instanceof Error ? first : (first as { err?: unknown } | null)?.err

          if (error instanceof Error && message === undefined) {
            method.call(this, first, error.name)
          } else {
            method.apply(this, args)
          }
        },
        // The one point every line goes through, whatever built it.
        streamWrite: redactLine
      }
    },
    destination
  )
}

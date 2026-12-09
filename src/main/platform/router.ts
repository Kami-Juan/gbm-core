import type { Envelope } from '@shared/contracts/common.contract'
import type { Logger } from 'pino'

import { AppError, toErrorEnvelope } from './errors'
import { createId } from './ids'
import type { Procedure } from './procedure'

export type Router = {
  channels: string[]
  dispatch: (channel: string, input?: unknown) => Promise<Envelope<unknown>>
}

export function createRouter(procedures: Procedure[], { logger }: { logger: Logger }): Router {
  const byChannel = indexByChannel(procedures)

  return {
    channels: [...byChannel.keys()],
    async dispatch(channel, input) {
      const requestId = createId()

      try {
        const target = byChannel.get(channel)

        if (!target) {
          throw new AppError('not_found', 'La operación solicitada no existe.', {
            reason: 'unknown_channel'
          })
        }

        return { ok: true, data: await target.run(input, { requestId }) }
      } catch (error) {
        if (error instanceof AppError) {
          return toErrorEnvelope(error, requestId)
        }

        // Unexpected errors may carry SQL or secrets: log them, never return them.
        logger.error({ err: error, channel, requestId }, 'procedure failed')

        return toErrorEnvelope(
          new AppError('internal_error', 'Ocurrió un error inesperado.'),
          requestId
        )
      }
    }
  }
}

function indexByChannel(procedures: Procedure[]): Map<string, Procedure> {
  const byChannel = new Map<string, Procedure>()

  for (const entry of procedures) {
    if (byChannel.has(entry.channel)) {
      throw new Error(`Duplicate procedure channel: ${entry.channel}`)
    }

    byChannel.set(entry.channel, entry)
  }

  return byChannel
}

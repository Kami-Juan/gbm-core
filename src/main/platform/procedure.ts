import { z } from 'zod'

import { AppError } from './errors'

export type RequestContext = {
  requestId: string
}

export type Procedure = {
  channel: string
  run: (rawInput: unknown, context: RequestContext) => Promise<unknown>
}

// A guard returns the context for the next step, or throws an AppError.
type Guard<TContext, TNext> = (context: TContext) => TNext | Promise<TNext>

type HandlerArgs<TInput, TContext> = {
  input: TInput
  ctx: TContext
}

// The order is fixed: parse the input, run the guards as declared, then the handler.
// Errors propagate to the router, which maps them to the envelope.
export function procedure(channel: string) {
  // A procedure that declares no input accepts no payload.
  return builder(channel, z.undefined(), (context) => context)
}

function builder<TInput, TContext extends RequestContext>(
  channel: string,
  schema: z.ZodType<TInput>,
  resolveContext: (context: RequestContext) => TContext | Promise<TContext>
) {
  return {
    input<TNextInput>(next: z.ZodType<TNextInput>) {
      return builder(channel, next, resolveContext)
    },
    use<TNextContext extends RequestContext>(guard: Guard<TContext, TNextContext>) {
      return builder(channel, schema, async (context) => guard(await resolveContext(context)))
    },
    handler(handle: (args: HandlerArgs<TInput, TContext>) => Promise<unknown>): Procedure {
      return {
        channel,
        run: async (rawInput, context) => {
          const input = parseInput(schema, rawInput)

          return handle({ input, ctx: await resolveContext(context) })
        }
      }
    }
  }
}

function parseInput<TInput>(schema: z.ZodType<TInput>, rawInput: unknown): TInput {
  const result = schema.safeParse(rawInput)

  if (result.success) {
    return result.data
  }

  throw new AppError('validation_error', 'Los datos enviados no son válidos.', {
    details: { fields: fieldErrors(result.error) }
  })
}

// Errors keyed by field path; `_` collects those about the payload as a whole.
function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {}

  for (const issue of error.issues) {
    const paths =
      issue.code === 'unrecognized_keys'
        ? issue.keys.map((key) => [...issue.path, key])
        : [issue.path]

    for (const path of paths) {
      ;(fields[path.join('.') || '_'] ??= []).push(issue.message)
    }
  }

  return fields
}

// Keeps secrets out of everything the app writes: log lines, console output and boot dialogs.

const CENSOR = '[redacted]'

// Matched against field names, at any depth.
// `params` are the values of a failed query, should one be logged outside `err`.
const SENSITIVE_KEY = /password|token|secret|authorization|cookie|email|^params$/i

// Secrets recognizable inside free text.
const SENSITIVE_TEXT: [RegExp, string][] = [
  [/[\w.+-]+@gbm\.com/gi, CENSOR],
  [/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${CENSOR}`],
  [/session_token=[^;\s"]+/gi, `session_token=${CENSOR}`]
]

const scrub = (text: string) =>
  SENSITIVE_TEXT.reduce((result, [pattern, censored]) => result.replace(pattern, censored), text)

// One serialized log line in, the same line without secrets out.
export function redactLine(line: string): string {
  const clean: unknown = JSON.parse(line, (key, value: unknown) => {
    if (SENSITIVE_KEY.test(key)) {
      return CENSOR
    }

    return typeof value === 'string' ? scrub(value) : value
  })

  return `${JSON.stringify(clean)}\n`
}

// Messages that repeat the values of a statement: drizzle's lists all its parameters, and
// PostgreSQL's data exceptions (class 22) quote the offending one. Other PostgreSQL messages
// name identifiers only and keep their values in `detail`, which is never read here.
function echoesValues(error: Error): boolean {
  const { code, severity } = error as { code?: unknown; severity?: unknown }

  return 'params' in error || (severity !== undefined && String(code).startsWith('22'))
}

function rootCause(error: Error): Error {
  return error.cause instanceof Error ? rootCause(error.cause) : error
}

// The stack without the message it starts with.
function frames({ stack, message }: Error): string | undefined {
  const start = stack?.indexOf(message) ?? -1

  return start < 0 ? undefined : stack?.slice(start + message.length)
}

// What may be said about an error: these properties and nothing else it carries.
export function describeError(error: unknown) {
  if (!(error instanceof Error)) {
    return { type: typeof error, message: scrub(String(error)) }
  }

  const root = rootCause(error)
  const { code, constraint } = root as { code?: unknown; constraint?: unknown }

  // The outer message is what the app chose to say; a failed query's gives way to its cause.
  const reported = 'params' in error ? root : error

  return {
    type: root.name,
    code,
    constraint,
    message: echoesValues(reported) ? undefined : scrub(reported.message),
    stack: frames(error)
  }
}

// The same, as one line for the operator.
export function errorMessage(error: unknown): string {
  const { type, code, message } = describeError(error)

  return message ?? `Falló una operación en la base de datos (${String(code ?? type)}).`
}

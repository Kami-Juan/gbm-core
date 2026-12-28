import type { Err } from '@shared/contracts/common.contract'
import type { ErrorCode } from '@shared/errors'

type AppErrorOptions = {
  reason?: string
  details?: unknown
}

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  validation_error: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  internal_error: 500
}

// The only error services and guards throw. `message` is user-facing Spanish.
export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly reason?: string
  readonly details?: unknown

  constructor(code: ErrorCode, message: string, { reason, details }: AppErrorOptions = {}) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = STATUS_BY_CODE[code]
    this.reason = reason
    this.details = details
  }
}

// A rule about one input field, shaped like the ones the input schema reports.
export function invalidField(field: string, message: string): AppError {
  return new AppError('validation_error', message, { details: { fields: { [field]: [message] } } })
}

export function toErrorEnvelope(error: AppError, requestId: string): Err {
  const { code, message, reason, details } = error

  return {
    ok: false,
    error: {
      code,
      message,
      requestId,
      ...(reason !== undefined && { reason }),
      ...(details !== undefined && { details })
    }
  }
}

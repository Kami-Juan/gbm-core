import type { ErrorCode } from '../errors'

type Ok<T> = { ok: true; data: T }

export type Err = {
  ok: false
  error: {
    code: ErrorCode
    reason?: string
    message: string
    details?: unknown
    requestId?: string
  }
}

export type Envelope<T> = Ok<T> | Err

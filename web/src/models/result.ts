export type AppFailureKind =
  | 'network'
  | 'notFound'
  | 'unauthorized'
  | 'forbidden'
  | 'premiumRequired'
  | 'rateLimited'
  | 'unknown'

export interface AppFailure {
  readonly kind: AppFailureKind
  readonly message: string
  readonly statusCode?: number
  readonly retryAfterSeconds?: number
  readonly isQuotaExceeded?: boolean
}

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly failure: AppFailure }

export function ok<T>(data: T): Result<T> {
  return { ok: true, data }
}

export function err<T = never>(
  kind: AppFailureKind,
  message: string,
  statusCode?: number,
  details?: {
    readonly retryAfterSeconds?: number
    readonly isQuotaExceeded?: boolean
  },
): Result<T> {
  return {
    ok: false,
    failure: {
      kind,
      message,
      statusCode,
      ...(details?.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: details.retryAfterSeconds }
        : {}),
      ...(details?.isQuotaExceeded ? { isQuotaExceeded: true } : {}),
    },
  }
}

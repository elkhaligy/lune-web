export const ErrorCodes = {
  invalidRequest: 'INVALID_REQUEST',
  unauthorized: 'UNAUTHORIZED',
  authUnavailable: 'AUTH_UNAVAILABLE',
  aiUnavailable: 'AI_UNAVAILABLE',
  dailyLimitReached: 'DAILY_LIMIT_REACHED',
  rateLimited: 'RATE_LIMITED',
  translationFailed: 'TRANSLATION_FAILED',
} as const

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]

export interface AppError {
  readonly code: ErrorCode
  readonly message: string
}

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: AppError }

export function ok<T>(data: T): Result<T> {
  return { ok: true, data }
}

export function err<T = never>(code: ErrorCode, message: string): Result<T> {
  return { ok: false, error: { code, message } }
}

export interface Clock {
  nowMs(): number
}

export const systemClock: Clock = {
  nowMs: () => Date.now(),
}

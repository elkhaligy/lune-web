/**
 * Shared Spotify Web API rate-limit cooldown gate.
 *
 * Every Spotify call shares one rolling 30-second rate-limit window, so pausing
 * all outgoing calls after a 429 prevents Spotify's re-arming cooldown trap.
 */

const FALLBACK_BACKOFF_SECONDS = [5, 10, 20, 30] as const
const QUOTA_FALLBACK_SECONDS = 60
const MAX_RETRY_AFTER_SECONDS = 300

export interface SpotifyRateLimitState {
  readonly active: boolean
  readonly retryAfterSeconds: number
  readonly isQuotaExceeded: boolean
}

let rateLimitUntilMs = 0
let consecutiveHits = 0
let quotaExceeded = false

export function parseRetryAfterSeconds(
  headerValue: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (!headerValue) return null
  const trimmed = headerValue.trim()
  if (!trimmed) return null

  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10)
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(MAX_RETRY_AFTER_SECONDS, parsed)
    }
    return null
  }

  const targetMs = Date.parse(trimmed)
  if (!Number.isFinite(targetMs)) return null
  const deltaSeconds = Math.ceil((targetMs - nowMs) / 1000)
  if (deltaSeconds <= 0) return null
  return Math.min(MAX_RETRY_AFTER_SECONDS, deltaSeconds)
}

export function isSpotifyQuotaExceededBody(bodyText: string): boolean {
  if (!bodyText) return false
  try {
    const parsed = JSON.parse(bodyText) as {
      reason?: string
      error?: { reason?: string }
    }
    return parsed?.reason === 'QUOTA_EXCEEDED' || parsed?.error?.reason === 'QUOTA_EXCEEDED'
  } catch {
    return bodyText.includes('QUOTA_EXCEEDED')
  }
}

export function getSpotifyRateLimitState(nowMs = Date.now()): SpotifyRateLimitState {
  const remainingMs = rateLimitUntilMs - nowMs
  if (remainingMs <= 0) {
    return { active: false, retryAfterSeconds: 0, isQuotaExceeded: false }
  }
  return {
    active: true,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    isQuotaExceeded: quotaExceeded,
  }
}

export function recordSpotifyRateLimit(options?: {
  readonly retryAfterHeader?: string | null
  readonly bodyText?: string
  readonly nowMs?: number
}): { readonly retryAfterSeconds: number; readonly isQuotaExceeded: boolean } {
  const now = options?.nowMs ?? Date.now()
  consecutiveHits += 1

  const isQuota = options?.bodyText ? isSpotifyQuotaExceededBody(options.bodyText) : false
  const headerSeconds = parseRetryAfterSeconds(options?.retryAfterHeader, now)
  const fallbackIndex = Math.min(consecutiveHits - 1, FALLBACK_BACKOFF_SECONDS.length - 1)
  const retryAfterSeconds =
    headerSeconds ?? (isQuota ? QUOTA_FALLBACK_SECONDS : FALLBACK_BACKOFF_SECONDS[fallbackIndex])

  rateLimitUntilMs = Math.max(rateLimitUntilMs, now + retryAfterSeconds * 1000)
  quotaExceeded = isQuota

  return { retryAfterSeconds, isQuotaExceeded: isQuota }
}

export function recordSpotifySuccess(): void {
  consecutiveHits = 0
  quotaExceeded = false
  rateLimitUntilMs = 0
}

export function resetSpotifyRateLimit(): void {
  consecutiveHits = 0
  quotaExceeded = false
  rateLimitUntilMs = 0
}

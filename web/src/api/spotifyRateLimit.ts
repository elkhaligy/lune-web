/**
 * Shared Spotify Web API rate-limit cooldown gate.
 *
 * Every Spotify call shares one rolling 30-second rate-limit window, so pausing
 * all outgoing calls after a 429 prevents Spotify's re-arming cooldown trap.
 * The cooldown is kept in localStorage so reloads and other tabs respect it too.
 */

/** Used when the browser cannot read `Retry-After`. */
const FALLBACK_BACKOFF_SECONDS = [5, 10, 20, 30, 60] as const
const QUOTA_BACKOFF_SECONDS = [60, 300, 900, 1800] as const
const MAX_RETRY_AFTER_SECONDS = 24 * 60 * 60
const STORAGE_KEY = 'lune_spotify_cooldown'

export interface SpotifyRateLimitState {
  readonly active: boolean
  readonly retryAfterSeconds: number
  readonly isQuotaExceeded: boolean
}

interface Cooldown {
  readonly untilMs: number
  readonly hits: number
  readonly isQuotaExceeded: boolean
}

const NO_COOLDOWN: Cooldown = { untilMs: 0, hits: 0, isQuotaExceeded: false }

let memory: Cooldown = NO_COOLDOWN

function readCooldown(): Cooldown {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Cooldown) : NO_COOLDOWN
  } catch {
    // Storage blocked or missing: this tab's memory still gates its own calls.
    return memory
  }
}

function writeCooldown(cooldown: Cooldown): void {
  memory = cooldown
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cooldown))
  } catch {
    // Memory copy above is enough for this tab.
  }
}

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
  const cooldown = readCooldown()
  const remainingMs = cooldown.untilMs - nowMs
  if (remainingMs <= 0) {
    return { active: false, retryAfterSeconds: 0, isQuotaExceeded: false }
  }
  return {
    active: true,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    isQuotaExceeded: cooldown.isQuotaExceeded,
  }
}

export function recordSpotifyRateLimit(options?: {
  readonly retryAfterHeader?: string | null
  readonly bodyText?: string
  readonly nowMs?: number
}): { readonly retryAfterSeconds: number; readonly isQuotaExceeded: boolean } {
  const now = options?.nowMs ?? Date.now()
  const previous = readCooldown()
  // Requests already in flight when the first 429 landed belong to the same hit.
  const hits = now < previous.untilMs ? previous.hits : previous.hits + 1

  const isQuota = options?.bodyText ? isSpotifyQuotaExceededBody(options.bodyText) : false
  const headerSeconds = parseRetryAfterSeconds(options?.retryAfterHeader, now)
  const backoff = isQuota ? QUOTA_BACKOFF_SECONDS : FALLBACK_BACKOFF_SECONDS
  const retryAfterSeconds = headerSeconds ?? backoff[Math.min(hits, backoff.length) - 1]

  writeCooldown({
    untilMs: Math.max(previous.untilMs, now + retryAfterSeconds * 1000),
    hits,
    isQuotaExceeded: isQuota,
  })

  return { retryAfterSeconds, isQuotaExceeded: isQuota }
}

export function recordSpotifySuccess(nowMs = Date.now()): void {
  const { untilMs, hits } = readCooldown()
  // A slower request finishing after a 429 must not cancel the cooldown.
  if (hits > 0 && nowMs >= untilMs) writeCooldown(NO_COOLDOWN)
}

export function resetSpotifyRateLimit(): void {
  writeCooldown(NO_COOLDOWN)
}

import { beforeEach, describe, expect, it } from 'vitest'
import {
  getSpotifyRateLimitState,
  isSpotifyQuotaExceededBody,
  parseRetryAfterSeconds,
  recordSpotifyRateLimit,
  recordSpotifySuccess,
  resetSpotifyRateLimit,
} from '@/api/spotifyRateLimit'

describe('spotifyRateLimit', () => {
  beforeEach(() => {
    resetSpotifyRateLimit()
  })

  it('parses integer and HTTP-date Retry-After headers', () => {
    expect(parseRetryAfterSeconds('7')).toBe(7)
    expect(parseRetryAfterSeconds(' 12 ')).toBe(12)
    expect(parseRetryAfterSeconds('0')).toBeNull()
    expect(parseRetryAfterSeconds(null)).toBeNull()

    const now = Date.parse('2026-12-29T12:00:00Z')
    expect(parseRetryAfterSeconds('Tue, 29 Dec 2026 12:00:09 GMT', now)).toBe(9)
  })

  it('detects QUOTA_EXCEEDED in Spotify 429 JSON bodies', () => {
    expect(isSpotifyQuotaExceededBody('{"error":{"status":429,"reason":"QUOTA_EXCEEDED"}}')).toBe(
      true,
    )
    expect(isSpotifyQuotaExceededBody('{"error":{"status":429,"message":"Too many requests"}}')).toBe(
      false,
    )
  })

  it('uses Retry-After when available and gates outgoing calls until expiry', () => {
    const start = 1_000_000
    const recorded = recordSpotifyRateLimit({ retryAfterHeader: '8', nowMs: start })
    expect(recorded).toEqual({ retryAfterSeconds: 8, isQuotaExceeded: false })

    expect(getSpotifyRateLimitState(start + 3_000)).toEqual({
      active: true,
      retryAfterSeconds: 5,
      isQuotaExceeded: false,
    })
    expect(getSpotifyRateLimitState(start + 8_001)).toEqual({
      active: false,
      retryAfterSeconds: 0,
      isQuotaExceeded: false,
    })
  })

  it('falls back to capped exponential backoff when CORS hides Retry-After', () => {
    const t0 = 2_000_000
    expect(recordSpotifyRateLimit({ retryAfterHeader: null, nowMs: t0 }).retryAfterSeconds).toBe(5)
    expect(
      recordSpotifyRateLimit({ retryAfterHeader: null, nowMs: t0 + 10_000 }).retryAfterSeconds,
    ).toBe(10)
    expect(
      recordSpotifyRateLimit({ retryAfterHeader: null, nowMs: t0 + 30_000 }).retryAfterSeconds,
    ).toBe(20)
    expect(
      recordSpotifyRateLimit({ retryAfterHeader: null, nowMs: t0 + 60_000 }).retryAfterSeconds,
    ).toBe(30)

    recordSpotifySuccess()
    expect(
      recordSpotifyRateLimit({ retryAfterHeader: null, nowMs: t0 + 100_000 }).retryAfterSeconds,
    ).toBe(5)
  })

  it('marks quota-exceeded responses distinctly', () => {
    const t0 = 3_000_000
    const recorded = recordSpotifyRateLimit({
      bodyText: '{"error":{"status":429,"reason":"QUOTA_EXCEEDED"}}',
      nowMs: t0,
    })
    expect(recorded).toEqual({ retryAfterSeconds: 60, isQuotaExceeded: true })
    expect(getSpotifyRateLimitState(t0 + 1_000).isQuotaExceeded).toBe(true)
  })
})

import type { AccountPreferences, AccountUser } from '@/models/auth'
import { err, ok, type Result } from '@/models/result'

export interface BackendSongTranslation {
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
  readonly cached: boolean
  readonly provider: string
}

export interface BackendWordLookup {
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
  readonly cached: boolean
  readonly provider: string
}

export interface BackendAccountMe {
  readonly user: AccountUser
  readonly preferences: AccountPreferences
}

export interface BackendHealth {
  readonly ok: boolean
  readonly authConfigured: boolean
  readonly aiConfigured: boolean
}

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ''
const BACKEND_URL = RAW_API_URL.trim().replace(/\/+$/, '')

const SONG_TIMEOUT_MS = 30_000
const WORD_TIMEOUT_MS = 12_000
const AUTH_TIMEOUT_MS = 10_000

export function isLuneBackendConfigured(): boolean {
  return BACKEND_URL.length > 0
}

export async function fetchBackendHealth(): Promise<Result<BackendHealth>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }
  try {
    const response = await fetch(`${BACKEND_URL}/health`, {
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    if (!response.ok) {
      return err('network', `Backend health check failed (${response.status}).`, response.status)
    }
    const body = (await response.json()) as Record<string, unknown>
    return ok({
      ok: Boolean(body.ok),
      authConfigured: Boolean(body.authConfigured),
      aiConfigured: Boolean(body.aiConfigured),
    })
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

export async function fetchBackendMe(): Promise<Result<BackendAccountMe | null>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }
  try {
    const response = await fetch(`${BACKEND_URL}/v1/me`, {
      credentials: 'include',
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    if (response.status === 401) {
      return ok(null)
    }
    if (!response.ok) {
      return err('network', `Account check failed (${response.status}).`, response.status)
    }
    const body = (await response.json()) as Record<string, unknown>
    const rawUser = body.user as Record<string, unknown> | undefined
    const rawPrefs = body.preferences as Record<string, unknown> | undefined
    if (!rawUser || typeof rawUser.id !== 'string' || typeof rawUser.name !== 'string') {
      return err('unknown', 'Unexpected account response from Lune backend.')
    }
    return ok({
      user: {
        id: rawUser.id,
        name: rawUser.name,
        email: typeof rawUser.email === 'string' ? rawUser.email : '',
        image: typeof rawUser.image === 'string' ? rawUser.image : null,
      },
      preferences: {
        targetLanguage:
          rawPrefs && typeof rawPrefs.targetLanguage === 'string' ? rawPrefs.targetLanguage : 'en',
        spotifyClientId:
          rawPrefs && typeof rawPrefs.spotifyClientId === 'string' ? rawPrefs.spotifyClientId : '',
      },
    })
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

export async function fetchBackendGoogleSignInUrl(callbackURL: string): Promise<Result<string>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }
  try {
    const response = await fetch(`${BACKEND_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL }),
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    if (response.status === 503) {
      return err('network', 'Google sign-in is not configured on the backend yet.', 503)
    }
    if (!response.ok) {
      return err('network', `Google sign-in could not start (${response.status}).`, response.status)
    }
    const body = (await response.json()) as Record<string, unknown>
    if (typeof body.url === 'string' && body.url.length > 0) {
      return ok(body.url)
    }
    return err('unknown', 'Missing Google sign-in URL from backend.')
  } catch {
    return err('network', 'Could not reach Lune backend to start Google sign-in.')
  }
}

export async function saveBackendPreferences(params: {
  targetLanguage?: string
  spotifyClientId?: string
}): Promise<Result<AccountPreferences>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }
  try {
    const response = await fetch(`${BACKEND_URL}/v1/me/preferences`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    if (response.status === 401) {
      return err('unauthorized', 'Sign in with Google first.', 401)
    }
    if (!response.ok) {
      return err('network', `Could not save preferences (${response.status}).`, response.status)
    }
    const body = (await response.json()) as Record<string, unknown>
    return ok({
      targetLanguage: typeof body.targetLanguage === 'string' ? body.targetLanguage : 'en',
      spotifyClientId: typeof body.spotifyClientId === 'string' ? body.spotifyClientId : '',
    })
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

export async function signOutBackendSession(): Promise<Result<void>> {
  if (!BACKEND_URL) return ok(undefined)
  try {
    await fetch(`${BACKEND_URL}/api/auth/sign-out`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    })
    return ok(undefined)
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

export async function fetchBackendSongTranslation(params: {
  title: string
  artist: string
  lines: readonly string[]
  targetLanguage: string
}): Promise<Result<BackendSongTranslation>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }

  try {
    const response = await fetch(`${BACKEND_URL}/v1/translations/song`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(SONG_TIMEOUT_MS),
    })

    if (response.status === 429) {
      return err('rateLimited', 'Backend translation limit reached.', 429)
    }
    if (!response.ok) {
      return err('network', `Backend translation unavailable (${response.status}).`, response.status)
    }

    const body = (await response.json()) as unknown
    if (
      !body ||
      typeof body !== 'object' ||
      !Array.isArray((body as Record<string, unknown>).translations)
    ) {
      return err('unknown', 'Unexpected answer from Lune backend.')
    }

    const record = body as Record<string, unknown>
    const translations = (record.translations as unknown[]).map((line) =>
      typeof line === 'string' ? line : '',
    )
    if (translations.length !== params.lines.length) {
      return err('unknown', 'Mismatched line count from Lune backend.')
    }

    return ok({
      sourceLanguage: typeof record.sourceLanguage === 'string' ? record.sourceLanguage : '',
      dialect: typeof record.dialect === 'string' ? record.dialect : '',
      translations,
      cached: Boolean(record.cached),
      provider: typeof record.provider === 'string' ? record.provider : '',
    })
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

export async function fetchBackendWordLookup(params: {
  word: string
  line: string
  prevLine?: string
  nextLine?: string
  songLanguage?: string
  targetLanguage: string
}): Promise<Result<BackendWordLookup>> {
  if (!BACKEND_URL) {
    return err('network', 'Lune backend is not configured.')
  }

  try {
    const response = await fetch(`${BACKEND_URL}/v1/translations/word`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(WORD_TIMEOUT_MS),
    })

    if (response.status === 429) {
      return err('rateLimited', 'AI limit reached. Try again later.', 429)
    }
    if (!response.ok) {
      return err('network', `Backend word lookup unavailable (${response.status}).`, response.status)
    }

    const body = (await response.json()) as unknown
    if (
      !body ||
      typeof body !== 'object' ||
      typeof (body as Record<string, unknown>).meaning !== 'string'
    ) {
      return err('unknown', 'Unexpected answer from Lune backend.')
    }

    const record = body as Record<string, unknown>
    const meaning = (record.meaning as string).trim()
    if (!meaning) {
      return err('unknown', 'Empty word meaning from Lune backend.')
    }

    return ok({
      meaning,
      lemma: typeof record.lemma === 'string' ? record.lemma.trim() : '',
      partOfSpeech: typeof record.partOfSpeech === 'string' ? record.partOfSpeech.trim() : '',
      note: typeof record.note === 'string' ? record.note.trim() : '',
      cached: Boolean(record.cached),
      provider: typeof record.provider === 'string' ? record.provider : '',
    })
  } catch {
    return err('network', 'Could not reach Lune backend.')
  }
}

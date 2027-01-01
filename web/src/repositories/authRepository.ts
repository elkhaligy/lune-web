import {
  fetchBackendGoogleSignInUrl,
  fetchBackendHealth,
  fetchBackendMe,
  isLuneBackendConfigured,
  saveBackendPreferences,
  signOutBackendSession,
  type BackendAccountMe,
} from '@/api/luneBackendApi'
import type { AccountPreferences, AuthMode, SpotifySession } from '@/models/auth'
import type { Result } from '@/models/result'
import {
  readLocalJson,
  readSessionString,
  removeLocalKey,
  removeSessionKey,
  writeLocalJson,
  writeSessionString,
} from '@/storage/browserStorage'

const CLIENT_ID_KEY = 'lune:spotify-client-id'
const TARGET_LANGUAGE_KEY = 'lune:target-language'
const AI_ENABLED_KEY = 'lune:ai-translation'
const SESSION_KEY = 'lune:spotify-session'
const MODE_KEY = 'lune:auth-mode'
const PKCE_VERIFIER_KEY = 'lune:pkce-verifier'
const PKCE_CLIENT_ID_KEY = 'lune:pkce-client-id'
const BOOT_INTRO_SEEN_KEY = 'lune:boot-intro-seen'

type SessionListener = (session: SpotifySession | null, mode: AuthMode | null) => void
const listeners = new Set<SessionListener>()

function notify(): void {
  const session = findSession()
  const mode = findAuthMode()
  for (const listener of listeners) {
    listener(session, mode)
  }
}

export function findSavedClientId(): string {
  return readLocalJson<string>(CLIENT_ID_KEY) ?? ''
}

export function saveClientId(clientId: string): void {
  writeLocalJson(CLIENT_ID_KEY, clientId.trim())
}

export function findTargetLanguage(): string {
  const saved = readLocalJson<string>(TARGET_LANGUAGE_KEY)
  return typeof saved === 'string' && saved.trim() ? saved.trim().toLowerCase() : 'en'
}

export function saveTargetLanguage(language: string): void {
  writeLocalJson(TARGET_LANGUAGE_KEY, language.trim().toLowerCase() || 'en')
}

export function findAiEnabled(): boolean {
  return readLocalJson<boolean>(AI_ENABLED_KEY) !== false
}

export function saveAiEnabled(enabled: boolean): void {
  writeLocalJson(AI_ENABLED_KEY, enabled)
}

export function findSession(): SpotifySession | null {
  return readLocalJson<SpotifySession>(SESSION_KEY)
}

export function saveSession(session: SpotifySession): void {
  writeLocalJson(SESSION_KEY, session)
  writeLocalJson(MODE_KEY, 'spotify' satisfies AuthMode)
  notify()
}

export function findAuthMode(): AuthMode | null {
  return readLocalJson<AuthMode>(MODE_KEY)
}

export function saveAuthMode(mode: AuthMode): void {
  writeLocalJson(MODE_KEY, mode)
  notify()
}

export function clearSession(): void {
  removeLocalKey(SESSION_KEY)
  removeLocalKey(MODE_KEY)
  notify()
}

export function savePendingPkce(clientId: string, verifier: string): void {
  writeSessionString(PKCE_CLIENT_ID_KEY, clientId)
  writeSessionString(PKCE_VERIFIER_KEY, verifier)
}

export function consumePendingPkce(): { clientId: string; verifier: string } | null {
  const clientId = readSessionString(PKCE_CLIENT_ID_KEY)
  const verifier = readSessionString(PKCE_VERIFIER_KEY)
  removeSessionKey(PKCE_CLIENT_ID_KEY)
  removeSessionKey(PKCE_VERIFIER_KEY)
  if (!clientId || !verifier) return null
  return { clientId, verifier }
}

export function hasSeenBootIntro(): boolean {
  return readSessionString(BOOT_INTRO_SEEN_KEY) === '1'
}

export function markBootIntroSeen(): void {
  writeSessionString(BOOT_INTRO_SEEN_KEY, '1')
}

export function watchAuthSession(listener: SessionListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function hasAccountBackend(): boolean {
  return isLuneBackendConfigured()
}

export async function findGoogleAuthAvailable(): Promise<boolean> {
  if (!isLuneBackendConfigured()) return false
  const result = await fetchBackendHealth()
  return result.ok && result.data.authConfigured
}

export function findAccountMe(): Promise<Result<BackendAccountMe | null>> {
  return fetchBackendMe()
}

export function requestGoogleSignInUrl(callbackURL: string): Promise<Result<string>> {
  return fetchBackendGoogleSignInUrl(callbackURL)
}

export function saveAccountPreferences(params: {
  targetLanguage?: string
  spotifyClientId?: string
}): Promise<Result<AccountPreferences>> {
  return saveBackendPreferences(params)
}

export function signOutAccount(): Promise<Result<void>> {
  return signOutBackendSession()
}

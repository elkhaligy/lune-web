export interface SpotifySession {
  readonly clientId: string
  readonly accessToken: string
  readonly refreshToken: string | null
  readonly expiresAtMs: number
}

export type AuthMode = 'spotify' | 'demo'

export type OnboardingStage = 'welcome' | 'spotify'

export interface AccountUser {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly image: string | null
}

export interface AccountPreferences {
  readonly targetLanguage: string
  readonly spotifyClientId: string
}

export interface TargetLanguageOption {
  readonly code: string
  readonly shortLabel: string
  readonly name: string
}

export const TARGET_LANGUAGES: readonly TargetLanguageOption[] = [
  { code: 'en', shortLabel: 'EN', name: 'English' },
  { code: 'ar', shortLabel: 'AR', name: 'العربية' },
  { code: 'fr', shortLabel: 'FR', name: 'Français' },
  { code: 'es', shortLabel: 'ES', name: 'Español' },
  { code: 'de', shortLabel: 'DE', name: 'Deutsch' },
  { code: 'ru', shortLabel: 'RU', name: 'Русский' },
]

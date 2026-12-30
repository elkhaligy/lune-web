export interface AuthConfig {
  readonly secret: string
  readonly baseUrl: string
  readonly googleClientId: string
  readonly googleClientSecret: string
  readonly trustedOrigins: readonly string[]
}

export interface AuthUserRow {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly image: string | null
}

export interface UserPreferencesRow {
  readonly userId: string
  readonly targetLanguage: string
  readonly spotifyClientId: string
  readonly updatedAt: number
}

export interface SaveUserPreferencesRow {
  readonly userId: string
  readonly targetLanguage: string
  readonly spotifyClientId: string
  readonly updatedAt: number
}

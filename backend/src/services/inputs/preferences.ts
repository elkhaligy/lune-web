export interface GetUserPreferencesInput {
  readonly userId: string
}

export interface SaveUserPreferencesInput {
  readonly userId: string
  readonly targetLanguage?: string
  readonly spotifyClientId?: string
}

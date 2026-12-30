export interface AccountUserResponse {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly image: string | null
}

export interface UserPreferencesResponse {
  readonly targetLanguage: string
  readonly spotifyClientId: string
}

export interface AccountMeResponse {
  readonly user: AccountUserResponse
  readonly preferences: UserPreferencesResponse
}

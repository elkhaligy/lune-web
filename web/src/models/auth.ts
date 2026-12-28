export interface SpotifySession {
  readonly clientId: string
  readonly accessToken: string
  readonly refreshToken: string | null
  readonly expiresAtMs: number
}

export type AuthMode = 'spotify' | 'demo'

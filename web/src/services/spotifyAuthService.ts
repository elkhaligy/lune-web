const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize'
const SPOTIFY_SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ')

const CLIENT_ID_PATTERN = /^[a-f0-9]{32}$/i

export function isValidClientId(raw: string): boolean {
  return CLIENT_ID_PATTERN.test(raw.trim())
}

export function validateClientId(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return 'Paste your Spotify Client ID to continue.'
  if (!isValidClientId(trimmed)) {
    return 'A Spotify Client ID is 32 letters and numbers from your Spotify Developer app.'
  }
  return null
}

export function buildSpotifyAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  codeChallenge: string
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId.trim(),
    response_type: 'code',
    redirect_uri: params.redirectUri,
    code_challenge_method: 'S256',
    code_challenge: params.codeChallenge,
    scope: SPOTIFY_SCOPES,
  })
  return `${SPOTIFY_AUTHORIZE_URL}?${query.toString()}`
}

import {
  exchangeSpotifyCode,
  fetchSpotifyDevices,
  fetchSpotifyLikedTracks,
  fetchSpotifyPlayback,
  fetchSpotifyPlaylistItems,
  fetchSpotifyPlaylists,
  refreshSpotifyToken,
  sendSpotifyCommand,
  startSpotifyPlayback,
} from '@/api/spotifyApi'
import { resetSpotifyRateLimit } from '@/api/spotifyRateLimit'
import type { SpotifySession } from '@/models/auth'
import type { PlaylistPage, PlaylistTracksPage } from '@/models/playlist'
import { err, ok, type Result } from '@/models/result'
import type { PlaybackSnapshot } from '@/models/track'
import { findSession, saveSession } from '@/repositories/authRepository'

const REFRESH_BUFFER_MS = 60_000

async function ensureFreshSession(): Promise<Result<SpotifySession>> {
  const session = findSession()
  if (!session) {
    return err('unauthorized', 'Not connected to Spotify.')
  }
  if (Date.now() + REFRESH_BUFFER_MS < session.expiresAtMs) {
    return ok(session)
  }
  if (!session.refreshToken) {
    return err('unauthorized', 'Spotify session expired. Please reconnect.')
  }
  const refreshed = await refreshSpotifyToken({
    clientId: session.clientId,
    refreshToken: session.refreshToken,
  })
  if (refreshed.ok) {
    saveSession(refreshed.data)
  }
  return refreshed
}

async function withFreshToken<T>(
  run: (accessToken: string) => Promise<Result<T>>,
): Promise<Result<T>> {
  const sessionResult = await ensureFreshSession()
  if (!sessionResult.ok) return sessionResult

  const first = await run(sessionResult.data.accessToken)
  if (!first.ok && first.failure.kind === 'unauthorized' && sessionResult.data.refreshToken) {
    const refreshed = await refreshSpotifyToken({
      clientId: sessionResult.data.clientId,
      refreshToken: sessionResult.data.refreshToken,
    })
    if (!refreshed.ok) return refreshed
    saveSession(refreshed.data)
    return run(refreshed.data.accessToken)
  }
  return first
}

export async function completeSpotifyLogin(params: {
  clientId: string
  code: string
  codeVerifier: string
  redirectUri: string
}): Promise<Result<SpotifySession>> {
  const result = await exchangeSpotifyCode(params)
  if (result.ok) {
    // A new sign-in may be a different developer app, so drop the old app's cooldown.
    resetSpotifyRateLimit()
    saveSession(result.data)
  }
  return result
}

export async function findSpotifyPlayback(): Promise<Result<PlaybackSnapshot>> {
  return withFreshToken(fetchSpotifyPlayback)
}

export async function findSpotifyPlaylists(
  offset = 0,
  limit = 50,
): Promise<Result<PlaylistPage>> {
  return withFreshToken((token) => fetchSpotifyPlaylists(token, offset, limit))
}

export async function findSpotifyPlaylistItems(
  playlistId: string,
  offset = 0,
  limit = 100,
): Promise<Result<PlaylistTracksPage>> {
  return withFreshToken((token) => fetchSpotifyPlaylistItems(token, playlistId, offset, limit))
}

export async function findSpotifyLikedTracks(
  offset = 0,
  limit = 50,
): Promise<Result<PlaylistTracksPage>> {
  return withFreshToken((token) => fetchSpotifyLikedTracks(token, offset, limit))
}

export async function playSpotifySelection(params: {
  contextUri?: string
  trackUris?: string[]
  offsetPosition?: number
  positionSeconds?: number
}): Promise<Result<void>> {
  const positionMs = Math.max(0, Math.round((params.positionSeconds ?? 0) * 1000))
  const body = params.contextUri
    ? {
        context_uri: params.contextUri,
        ...(params.offsetPosition !== undefined
          ? { offset: { position: params.offsetPosition } }
          : {}),
        position_ms: positionMs,
      }
    : {
        uris: params.trackUris ?? [],
        position_ms: positionMs,
      }

  return withFreshToken(async (token) => {
    const attempt = await startSpotifyPlayback(token, body)
    if (attempt.ok || attempt.failure.kind !== 'notFound') {
      return attempt
    }

    // No active device: check if any Spotify Connect device is awake and target it.
    const devicesResult = await fetchSpotifyDevices(token)
    if (!devicesResult.ok || devicesResult.data.length === 0) {
      return attempt
    }
    const target =
      devicesResult.data.find((device) => device.isActive) ?? devicesResult.data[0]
    return startSpotifyPlayback(token, body, target.id)
  })
}

export async function pauseSpotifyPlayback(): Promise<Result<void>> {
  return withFreshToken((token) => sendSpotifyCommand(token, 'PUT', '/me/player/pause'))
}

export async function resumeSpotifyPlayback(): Promise<Result<void>> {
  return withFreshToken((token) => sendSpotifyCommand(token, 'PUT', '/me/player/play'))
}

export async function skipSpotifyNext(): Promise<Result<void>> {
  return withFreshToken((token) => sendSpotifyCommand(token, 'POST', '/me/player/next'))
}

export async function skipSpotifyPrevious(): Promise<Result<void>> {
  return withFreshToken((token) => sendSpotifyCommand(token, 'POST', '/me/player/previous'))
}

export async function seekSpotifyPlayback(positionSeconds: number): Promise<Result<void>> {
  const positionMs = Math.max(0, Math.round(positionSeconds * 1000))
  return withFreshToken((token) =>
    sendSpotifyCommand(token, 'PUT', `/me/player/seek?position_ms=${positionMs}`),
  )
}

export async function setSpotifyVolume(volume: number): Promise<Result<void>> {
  const percent = Math.max(0, Math.min(100, Math.round(volume * 100)))
  return withFreshToken((token) =>
    sendSpotifyCommand(token, 'PUT', `/me/player/volume?volume_percent=${percent}`),
  )
}

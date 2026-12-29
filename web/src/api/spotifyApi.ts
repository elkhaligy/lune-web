import {
  getSpotifyRateLimitState,
  recordSpotifyRateLimit,
  recordSpotifySuccess,
} from '@/api/spotifyRateLimit'
import type { SpotifySession } from '@/models/auth'
import type {
  PlaylistPage,
  PlaylistSummary,
  PlaylistTrack,
  PlaylistTracksPage,
  SpotifyDevice,
} from '@/models/playlist'
import { err, ok, type Result } from '@/models/result'
import type { PlaybackSnapshot, Track } from '@/models/track'

const ACCOUNTS_TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API_BASE = 'https://api.spotify.com/v1'
const PLAYLIST_ITEMS_FIELDS =
  'total,next,items(is_local,item(id,uri,name,type,duration_ms,artists(name),album(name,images)),track(id,uri,name,type,duration_ms,artists(name),album(name,images)))'

function activeCooldownFailure<T = never>(message: string): Result<T> | null {
  const limit = getSpotifyRateLimitState()
  if (!limit.active) return null
  return err('rateLimited', message, 429, {
    retryAfterSeconds: limit.retryAfterSeconds,
    isQuotaExceeded: limit.isQuotaExceeded,
  })
}

async function handleRateLimitResponse<T = never>(
  response: Response,
  message: string,
): Promise<Result<T>> {
  const retryAfterHeader = response.headers.get('Retry-After')
  const bodyText = await response.text().catch(() => '')
  const recorded = recordSpotifyRateLimit({ retryAfterHeader, bodyText })
  const displayMessage = recorded.isQuotaExceeded
    ? 'Spotify app quota reached. Try again later.'
    : message
  return err('rateLimited', displayMessage, 429, {
    retryAfterSeconds: recorded.retryAfterSeconds,
    isQuotaExceeded: recorded.isQuotaExceeded,
  })
}

interface SpotifyTokenPayload {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface SpotifyImagePayload {
  url?: string
  width?: number | null
}

interface SpotifyTrackPayload {
  id?: string | null
  uri?: string
  name?: string
  type?: string
  duration_ms?: number
  artists?: Array<{ name?: string }>
  album?: {
    name?: string
    images?: SpotifyImagePayload[]
  }
}

interface SpotifyPlayerPayload {
  is_playing?: boolean
  progress_ms?: number | null
  currently_playing_type?: string
  device?: {
    is_active?: boolean
    volume_percent?: number | null
  } | null
  item?: SpotifyTrackPayload | null
}

interface SpotifyPlaylistsPayload {
  total?: number
  next?: string | null
  items?: Array<{
    id?: string
    name?: string
    uri?: string
    snapshot_id?: string | null
    images?: SpotifyImagePayload[] | null
    owner?: { display_name?: string | null; id?: string }
    tracks?: { total?: number }
    items?: { total?: number }
  } | null>
}

interface SpotifyPlaylistItemsPayload {
  total?: number
  next?: string | null
  items?: Array<{
    is_local?: boolean
    track?: SpotifyTrackPayload | null
    item?: SpotifyTrackPayload | null
  } | null>
}

interface SpotifyDevicesPayload {
  devices?: Array<{
    id?: string | null
    name?: string
    type?: string
    is_active?: boolean
  }>
}

function mapTrackPayload(item: SpotifyTrackPayload): Track | null {
  if (!item.id || (item.type && item.type !== 'track')) return null
  return {
    id: item.id,
    title: item.name ?? '',
    artist: (item.artists ?? [])
      .map((artist) => artist.name ?? '')
      .filter(Boolean)
      .join(', '),
    album: item.album?.name ?? '',
    durationSeconds: (item.duration_ms ?? 0) / 1000,
    isAdvertisement: false,
    coverUrl: item.album?.images?.[0]?.url ?? '',
  }
}

export async function exchangeSpotifyCode(params: {
  clientId: string
  code: string
  codeVerifier: string
  redirectUri: string
}): Promise<Result<SpotifySession>> {
  try {
    const body = new URLSearchParams({
      client_id: params.clientId,
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    })
    const response = await fetch(ACCOUNTS_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    const payload = (await response.json()) as SpotifyTokenPayload
    if (!response.ok || !payload.access_token) {
      return err(
        'unauthorized',
        payload.error_description ?? payload.error ?? 'Spotify sign-in failed.',
        response.status,
      )
    }
    return ok({
      clientId: params.clientId,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token ?? null,
      expiresAtMs: Date.now() + (payload.expires_in ?? 3600) * 1000,
    })
  } catch {
    return err('network', 'Could not reach Spotify to complete sign-in.')
  }
}

export async function refreshSpotifyToken(params: {
  clientId: string
  refreshToken: string
}): Promise<Result<SpotifySession>> {
  try {
    const body = new URLSearchParams({
      client_id: params.clientId,
      grant_type: 'refresh_token',
      refresh_token: params.refreshToken,
    })
    const response = await fetch(ACCOUNTS_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    const payload = (await response.json()) as SpotifyTokenPayload
    if (!response.ok || !payload.access_token) {
      return err(
        'unauthorized',
        payload.error_description ?? 'Your Spotify session expired. Please reconnect.',
        response.status,
      )
    }
    return ok({
      clientId: params.clientId,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token ?? params.refreshToken,
      expiresAtMs: Date.now() + (payload.expires_in ?? 3600) * 1000,
    })
  } catch {
    return err('network', 'Could not refresh Spotify session.')
  }
}

export async function fetchSpotifyPlayback(
  accessToken: string,
): Promise<Result<PlaybackSnapshot>> {
  const cooldown = activeCooldownFailure<PlaybackSnapshot>(
    'Spotify rate limit reached. Slowing down…',
  )
  if (cooldown) return cooldown

  try {
    const response = await fetch(`${API_BASE}/me/player`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })

    if (response.status === 204) {
      recordSpotifySuccess()
      return ok({
        isDeviceActive: false,
        track: null,
        isPlaying: false,
        positionSeconds: 0,
        volume: 0.8,
        capturedAtMs: Date.now(),
      })
    }

    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'forbidden',
        'Spotify refused access (403). Make sure your account is added in your Spotify Developer app settings.',
        403,
      )
    }
    if (response.status === 429) {
      return handleRateLimitResponse(response, 'Spotify rate limit reached. Slowing down…')
    }
    if (!response.ok) {
      return err('unknown', `Spotify returned status ${response.status}.`, response.status)
    }

    recordSpotifySuccess()
    const payload = (await response.json()) as SpotifyPlayerPayload
    const isAd = payload.currently_playing_type === 'ad'
    const item = payload.item
    const track: Track | null = item?.id
      ? {
          id: item.id,
          title: item.name ?? '',
          artist: (item.artists ?? [])
            .map((artist) => artist.name ?? '')
            .filter(Boolean)
            .join(', '),
          album: item.album?.name ?? '',
          durationSeconds: (item.duration_ms ?? 0) / 1000,
          isAdvertisement: isAd,
          coverUrl: item.album?.images?.[0]?.url ?? '',
        }
      : isAd
        ? {
            id: 'ad',
            title: 'Advertisement',
            artist: 'Spotify',
            album: '',
            durationSeconds: 0,
            isAdvertisement: true,
            coverUrl: '',
          }
        : null

    const volumePercent = payload.device?.volume_percent
    return ok({
      isDeviceActive: Boolean(payload.device?.is_active ?? track !== null),
      track,
      isPlaying: Boolean(payload.is_playing),
      positionSeconds: (payload.progress_ms ?? 0) / 1000,
      volume: typeof volumePercent === 'number' ? volumePercent / 100 : 0.8,
      capturedAtMs: Date.now(),
    })
  } catch {
    return err('network', 'Could not reach Spotify.')
  }
}

export async function fetchSpotifyPlaylists(
  accessToken: string,
  offset = 0,
  limit = 50,
): Promise<Result<PlaylistPage>> {
  const cooldown = activeCooldownFailure<PlaylistPage>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const response = await fetch(
      `${API_BASE}/me/playlists?limit=${limit}&offset=${offset}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'forbidden',
        'Playlist access needs updated Spotify permissions. Reconnect Spotify to view your playlists.',
        403,
      )
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    if (!response.ok) {
      return err('unknown', `Could not load playlists (${response.status}).`, response.status)
    }

    recordSpotifySuccess()
    const payload = (await response.json()) as SpotifyPlaylistsPayload
    const rawItems = payload.items ?? []
    const items: PlaylistSummary[] = []
    for (const entry of rawItems) {
      if (!entry?.id || !entry.uri) continue
      items.push({
        id: entry.id,
        name: entry.name?.trim() || 'Untitled playlist',
        uri: entry.uri,
        coverUrl: entry.images?.[0]?.url ?? '',
        ownerName: entry.owner?.display_name?.trim() || entry.owner?.id || '',
        trackCount: entry.items?.total ?? entry.tracks?.total ?? null,
        isLikedSongs: false,
        snapshotId: entry.snapshot_id ?? null,
      })
    }

    const total = payload.total ?? offset + rawItems.length
    const nextOffset = payload.next ? offset + rawItems.length : null
    return ok({ items, nextOffset, total })
  } catch {
    return err('network', 'Could not reach Spotify to load playlists.')
  }
}

export async function fetchSpotifyPlaylistItems(
  accessToken: string,
  playlistId: string,
  offset = 0,
  limit = 100,
): Promise<Result<PlaylistTracksPage>> {
  const cooldown = activeCooldownFailure<PlaylistTracksPage>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const query = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
      fields: PLAYLIST_ITEMS_FIELDS,
    })
    const response = await fetch(
      `${API_BASE}/playlists/${encodeURIComponent(playlistId)}/items?${query.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'forbidden',
        'Reconnect Spotify to grant permission to read playlist tracks.',
        403,
      )
    }
    if (response.status === 404) {
      return err(
        'notFound',
        'Spotify hides track lists for editorial and personalized playlists on Personal apps. You can still play it directly.',
        404,
      )
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    if (!response.ok) {
      return err('unknown', `Could not load playlist tracks (${response.status}).`, response.status)
    }

    recordSpotifySuccess()
    const payload = (await response.json()) as SpotifyPlaylistItemsPayload
    const rawItems = payload.items ?? []
    const items: PlaylistTrack[] = []
    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i]
      if (!entry || entry.is_local) continue
      const trackPayload = entry.item ?? entry.track
      if (!trackPayload?.uri) continue
      const track = mapTrackPayload(trackPayload)
      if (!track) continue
      items.push({
        track,
        uri: trackPayload.uri,
        position: offset + i,
      })
    }

    const total = payload.total ?? offset + rawItems.length
    const nextOffset = payload.next ? offset + rawItems.length : null
    return ok({ items, nextOffset, total })
  } catch {
    return err('network', 'Could not reach Spotify to load playlist tracks.')
  }
}

export async function fetchSpotifyLikedTracks(
  accessToken: string,
  offset = 0,
  limit = 50,
): Promise<Result<PlaylistTracksPage>> {
  const cooldown = activeCooldownFailure<PlaylistTracksPage>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const response = await fetch(
      `${API_BASE}/me/tracks?limit=${limit}&offset=${offset}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'forbidden',
        'Reconnect Spotify to grant permission to read your Liked Songs.',
        403,
      )
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    if (!response.ok) {
      return err('unknown', `Could not load Liked Songs (${response.status}).`, response.status)
    }

    recordSpotifySuccess()
    const payload = (await response.json()) as SpotifyPlaylistItemsPayload
    const rawItems = payload.items ?? []
    const items: PlaylistTrack[] = []
    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i]
      const trackPayload = entry?.track ?? entry?.item
      if (!trackPayload?.uri) continue
      const track = mapTrackPayload(trackPayload)
      if (!track) continue
      items.push({
        track,
        uri: trackPayload.uri,
        position: offset + i,
      })
    }

    const total = payload.total ?? offset + rawItems.length
    const nextOffset = payload.next ? offset + rawItems.length : null
    return ok({ items, nextOffset, total })
  } catch {
    return err('network', 'Could not reach Spotify to load Liked Songs.')
  }
}

export async function fetchSpotifyDevices(
  accessToken: string,
): Promise<Result<SpotifyDevice[]>> {
  const cooldown = activeCooldownFailure<SpotifyDevice[]>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const response = await fetch(`${API_BASE}/me/player/devices`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    if (!response.ok) {
      return err('unknown', `Could not check Spotify devices (${response.status}).`, response.status)
    }
    recordSpotifySuccess()
    const payload = (await response.json()) as SpotifyDevicesPayload
    const devices: SpotifyDevice[] = []
    for (const device of payload.devices ?? []) {
      if (!device.id) continue
      devices.push({
        id: device.id,
        name: device.name ?? 'Spotify',
        type: device.type ?? 'Device',
        isActive: Boolean(device.is_active),
      })
    }
    return ok(devices)
  } catch {
    return err('network', 'Could not reach Spotify.')
  }
}

export async function startSpotifyPlayback(
  accessToken: string,
  body: {
    context_uri?: string
    uris?: string[]
    offset?: { position: number } | { uri: string }
    position_ms?: number
  },
  deviceId?: string,
): Promise<Result<void>> {
  const cooldown = activeCooldownFailure<void>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const endpoint = deviceId
      ? `${API_BASE}/me/player/play?device_id=${encodeURIComponent(deviceId)}`
      : `${API_BASE}/me/player/play`
    const response = await fetch(endpoint, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (response.status === 204 || response.ok) {
      recordSpotifySuccess()
      return ok(undefined)
    }
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'premiumRequired',
        'Starting playback from Lune requires Spotify Premium.',
        403,
      )
    }
    if (response.status === 404) {
      return err(
        'notFound',
        'No active Spotify device found. Open Spotify on your phone or computer first.',
        404,
      )
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    return err('unknown', `Could not start playback (${response.status}).`, response.status)
  } catch {
    return err('network', 'Could not reach Spotify.')
  }
}

export async function sendSpotifyCommand(
  accessToken: string,
  method: 'PUT' | 'POST',
  endpoint: string,
): Promise<Result<void>> {
  const cooldown = activeCooldownFailure<void>(
    'Spotify rate limit reached. Try again in a moment.',
  )
  if (cooldown) return cooldown

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (response.status === 204 || response.ok) {
      recordSpotifySuccess()
      return ok(undefined)
    }
    if (response.status === 401) {
      return err('unauthorized', 'Spotify session expired.', 401)
    }
    if (response.status === 403) {
      return err(
        'premiumRequired',
        'Playback control via Spotify Web API requires Spotify Premium.',
        403,
      )
    }
    if (response.status === 404) {
      return err('notFound', 'No active Spotify device found. Open Spotify and start a song.', 404)
    }
    if (response.status === 429) {
      return handleRateLimitResponse(
        response,
        'Spotify rate limit reached. Try again in a moment.',
      )
    }
    return err('unknown', `Spotify command failed (${response.status}).`, response.status)
  } catch {
    return err('network', 'Could not reach Spotify.')
  }
}

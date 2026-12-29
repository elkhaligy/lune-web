import type { AuthMode } from '@/models/auth'
import {
  LIKED_SONGS_PLAYLIST_ID,
  type PlaylistPage,
  type PlaylistSummary,
  type PlaylistTrack,
  type PlaylistTracksPage,
} from '@/models/playlist'
import { ok, type Result } from '@/models/result'
import { findDemoTrack } from '@/repositories/demoRepository'
import { playLiveSelection } from '@/repositories/playbackRepository'
import {
  findSpotifyLikedTracks,
  findSpotifyPlaylistItems,
  findSpotifyPlaylists,
} from '@/repositories/spotifyRepository'
import {
  clearCachedPlaylistTracks,
  readCachedPlaylistTracks,
  writeCachedPlaylistTracks,
} from '@/storage/playlistCacheStorage'

const LIKED_SONGS_SUMMARY: PlaylistSummary = {
  id: LIKED_SONGS_PLAYLIST_ID,
  name: 'Liked Songs',
  uri: 'spotify:collection:tracks',
  coverUrl: '',
  ownerName: 'Your Library',
  trackCount: null,
  isLikedSongs: true,
  snapshotId: null,
}

const DEMO_PLAYLIST_ID = 'demo-french-nights'
const MAX_LIKED_QUEUE_URIS = 50

interface CachedTracksEntry {
  readonly snapshotId: string | null
  readonly page: PlaylistTracksPage
}

let cachedPlaylists: PlaylistPage | null = null
const cachedTracksById = new Map<string, CachedTracksEntry>()

function mergeTracksPages(
  existing: PlaylistTracksPage | undefined,
  incoming: PlaylistTracksPage,
): PlaylistTracksPage {
  if (!existing) return incoming
  const seenPositions = new Set(existing.items.map((item) => item.position))
  const appended = incoming.items.filter((item) => !seenPositions.has(item.position))
  return {
    items: [...existing.items, ...appended],
    nextOffset: incoming.nextOffset,
    total: incoming.total,
  }
}

export function clearPlaylistCache(options?: { includePersistent?: boolean }): void {
  cachedPlaylists = null
  cachedTracksById.clear()
  if (options?.includePersistent) {
    void clearCachedPlaylistTracks()
  }
}

export async function findUserPlaylists(
  mode: AuthMode,
  options?: { offset?: number; forceRefresh?: boolean },
): Promise<Result<PlaylistPage>> {
  const offset = options?.offset ?? 0

  if (mode === 'demo') {
    const demoTrack = findDemoTrack()
    return ok({
      items: [
        {
          id: DEMO_PLAYLIST_ID,
          name: 'Lune Demo',
          uri: `demo:playlist:${DEMO_PLAYLIST_ID}`,
          coverUrl: demoTrack.coverUrl,
          ownerName: 'Lune',
          trackCount: 1,
          isLikedSongs: false,
          snapshotId: null,
        },
      ],
      nextOffset: null,
      total: 1,
    })
  }

  if (offset === 0 && !options?.forceRefresh && cachedPlaylists) {
    return ok(cachedPlaylists)
  }

  const result = await findSpotifyPlaylists(offset)
  if (!result.ok) return result

  if (offset === 0) {
    const merged: PlaylistPage = {
      items: [LIKED_SONGS_SUMMARY, ...result.data.items],
      nextOffset: result.data.nextOffset,
      total: result.data.total + 1,
    }
    cachedPlaylists = merged
    return ok(merged)
  }

  if (cachedPlaylists) {
    const merged: PlaylistPage = {
      items: [...cachedPlaylists.items, ...result.data.items],
      nextOffset: result.data.nextOffset,
      total: result.data.total + 1,
    }
    cachedPlaylists = merged
    return ok(merged)
  }

  return result
}

export async function findPlaylistTracks(
  mode: AuthMode,
  playlistId: string,
  options?: { offset?: number; forceRefresh?: boolean; snapshotId?: string | null },
): Promise<Result<PlaylistTracksPage>> {
  const offset = options?.offset ?? 0
  const snapshotId = options?.snapshotId ?? null

  if (mode === 'demo') {
    const demoTrack = findDemoTrack()
    return ok({
      items: [
        {
          track: demoTrack,
          uri: `demo:track:${demoTrack.id}`,
          position: 0,
        },
      ],
      nextOffset: null,
      total: 1,
    })
  }

  if (offset === 0 && !options?.forceRefresh) {
    const cached = cachedTracksById.get(playlistId)
    if (cached && (snapshotId === null || cached.snapshotId === snapshotId)) {
      return ok(cached.page)
    }

    // For regular playlists, a matching snapshot_id validates the IndexedDB cache with 0 API calls.
    if (playlistId !== LIKED_SONGS_PLAYLIST_ID && snapshotId) {
      const persisted = await readCachedPlaylistTracks(playlistId)
      if (persisted && persisted.snapshotId === snapshotId) {
        cachedTracksById.set(playlistId, { snapshotId, page: persisted.page })
        return ok(persisted.page)
      }
    }
  }

  const result =
    playlistId === LIKED_SONGS_PLAYLIST_ID
      ? await findSpotifyLikedTracks(offset)
      : await findSpotifyPlaylistItems(playlistId, offset)
  if (!result.ok) return result

  if (offset === 0) {
    // Liked Songs has no snapshot_id: if page 0 matches total and newest track,
    // hydrate the rest of the persisted list without re-fetching older pages.
    if (playlistId === LIKED_SONGS_PLAYLIST_ID && !options?.forceRefresh) {
      const persisted = await readCachedPlaylistTracks(playlistId)
      const firstFresh = result.data.items[0]?.uri ?? null
      const firstPersisted = persisted?.page.items[0]?.uri ?? null
      if (
        persisted &&
        persisted.page.total === result.data.total &&
        firstFresh === firstPersisted &&
        persisted.page.items.length >= result.data.items.length
      ) {
        cachedTracksById.set(playlistId, { snapshotId: null, page: persisted.page })
        return ok(persisted.page)
      }
    }

    cachedTracksById.set(playlistId, { snapshotId, page: result.data })
    void writeCachedPlaylistTracks({
      playlistId,
      snapshotId,
      page: result.data,
      updatedAtMs: Date.now(),
    })
    return result
  }

  const existing = cachedTracksById.get(playlistId)
  const merged = mergeTracksPages(existing?.page, result.data)
  const effectiveSnapshotId = snapshotId ?? existing?.snapshotId ?? null
  cachedTracksById.set(playlistId, { snapshotId: effectiveSnapshotId, page: merged })
  void writeCachedPlaylistTracks({
    playlistId,
    snapshotId: effectiveSnapshotId,
    page: merged,
    updatedAtMs: Date.now(),
  })
  return ok(merged)
}

export async function playFromPlaylist(
  playlist: PlaylistSummary,
  params: {
    selected?: PlaylistTrack
    loadedTracks?: PlaylistTrack[]
    nowMs: number
  },
): Promise<Result<void>> {
  if (playlist.isLikedSongs) {
    const list = params.loadedTracks ?? []
    const startIdx = params.selected
      ? Math.max(
          0,
          list.findIndex(
            (item) =>
              item.uri === params.selected?.uri && item.position === params.selected?.position,
          ),
        )
      : 0
    const slice = list.slice(startIdx, startIdx + MAX_LIKED_QUEUE_URIS)
    const uris = slice.length > 0 ? slice.map((item) => item.uri) : params.selected ? [params.selected.uri] : []
    return playLiveSelection(
      {
        trackUris: uris,
        optimisticTrack: params.selected?.track ?? slice[0]?.track ?? null,
      },
      params.nowMs,
    )
  }

  return playLiveSelection(
    {
      contextUri: playlist.uri,
      offsetPosition: params.selected?.position,
      optimisticTrack: params.selected?.track ?? params.loadedTracks?.[0]?.track ?? null,
    },
    params.nowMs,
  )
}

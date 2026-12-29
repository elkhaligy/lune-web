import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LIKED_SONGS_PLAYLIST_ID,
  type PlaylistTrack,
  type PlaylistTracksPage,
} from '@/models/playlist'
import { ok } from '@/models/result'
import type { CachedPlaylistTracksRecord } from '@/storage/playlistCacheStorage'

const mockFindSpotifyPlaylistItems = vi.fn()
const mockFindSpotifyLikedTracks = vi.fn()
const mockFindSpotifyPlaylists = vi.fn()

const fakeStore = new Map<string, CachedPlaylistTracksRecord>()

vi.mock('@/repositories/spotifyRepository', () => ({
  findSpotifyPlaylists: (...args: unknown[]) => mockFindSpotifyPlaylists(...args),
  findSpotifyPlaylistItems: (...args: unknown[]) => mockFindSpotifyPlaylistItems(...args),
  findSpotifyLikedTracks: (...args: unknown[]) => mockFindSpotifyLikedTracks(...args),
}))

vi.mock('@/storage/playlistCacheStorage', () => ({
  readCachedPlaylistTracks: async (id: string) => fakeStore.get(id) ?? null,
  writeCachedPlaylistTracks: async (record: CachedPlaylistTracksRecord) => {
    fakeStore.set(record.playlistId, record)
  },
  clearCachedPlaylistTracks: async () => {
    fakeStore.clear()
  },
}))

import { clearPlaylistCache, findPlaylistTracks } from '@/repositories/playlistRepository'

function makeTrack(position: number, title: string): PlaylistTrack {
  return {
    uri: `spotify:track:cache-${position}`,
    position,
    track: {
      id: `cache-${position}`,
      title,
      artist: 'Artist',
      album: 'Album',
      durationSeconds: 200,
      isAdvertisement: false,
      coverUrl: '',
    },
  }
}

describe('playlistRepository persistent snapshot_id cache', () => {
  beforeEach(() => {
    fakeStore.clear()
    clearPlaylistCache({ includePersistent: true })
    mockFindSpotifyPlaylistItems.mockReset()
    mockFindSpotifyLikedTracks.mockReset()
    mockFindSpotifyPlaylists.mockReset()
  })

  it('hydrates regular playlists from IndexedDB with 0 API calls when snapshotId matches', async () => {
    const storedPage: PlaylistTracksPage = {
      items: [makeTrack(0, 'Été de verre'), makeTrack(1, 'ضوء القمر')],
      nextOffset: null,
      total: 2,
    }
    fakeStore.set('pl-cached', {
      playlistId: 'pl-cached',
      snapshotId: 'snap-42',
      page: storedPage,
      updatedAtMs: 1_700_000_000_000,
    })

    const hit = await findPlaylistTracks('spotify', 'pl-cached', {
      offset: 0,
      snapshotId: 'snap-42',
    })
    expect(hit).toEqual(ok(storedPage))
    expect(mockFindSpotifyPlaylistItems).not.toHaveBeenCalled()

    // Changed snapshotId bypasses stale cache and fetches fresh tracks.
    const freshPage: PlaylistTracksPage = {
      items: [makeTrack(0, 'New Song')],
      nextOffset: null,
      total: 1,
    }
    mockFindSpotifyPlaylistItems.mockResolvedValueOnce(ok(freshPage))

    const miss = await findPlaylistTracks('spotify', 'pl-cached', {
      offset: 0,
      snapshotId: 'snap-43',
    })
    expect(miss).toEqual(ok(freshPage))
    expect(mockFindSpotifyPlaylistItems).toHaveBeenCalledTimes(1)
  })

  it('hydrates full Liked Songs cache when page 0 total and newest track match', async () => {
    const allTracks = [
      makeTrack(0, 'Newest Liked'),
      makeTrack(1, 'Older Liked 1'),
      makeTrack(2, 'Older Liked 2'),
    ]
    fakeStore.set(LIKED_SONGS_PLAYLIST_ID, {
      playlistId: LIKED_SONGS_PLAYLIST_ID,
      snapshotId: null,
      page: { items: allTracks, nextOffset: null, total: 3 },
      updatedAtMs: 1_700_000_000_000,
    })

    // Page 0 confirms total=3 and same first track URI
    mockFindSpotifyLikedTracks.mockResolvedValueOnce(
      ok({ items: [allTracks[0]], nextOffset: 50, total: 3 }),
    )

    const result = await findPlaylistTracks('spotify', LIKED_SONGS_PLAYLIST_ID, { offset: 0 })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.items).toHaveLength(3)
      expect(result.data.nextOffset).toBeNull()
    }
    expect(mockFindSpotifyLikedTracks).toHaveBeenCalledTimes(1)
  })
})

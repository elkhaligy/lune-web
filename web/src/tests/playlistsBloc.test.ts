import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIKED_SONGS_PLAYLIST_ID, type PlaylistSummary, type PlaylistTrack } from '@/models/playlist'
import { err, ok } from '@/models/result'

const mockFindUserPlaylists = vi.fn()
const mockFindPlaylistTracks = vi.fn()
const mockPlayFromPlaylist = vi.fn()
const mockClearPlaylistCache = vi.fn()

vi.mock('@/repositories/playlistRepository', () => ({
  findUserPlaylists: (...args: unknown[]) => mockFindUserPlaylists(...args),
  findPlaylistTracks: (...args: unknown[]) => mockFindPlaylistTracks(...args),
  playFromPlaylist: (...args: unknown[]) => mockPlayFromPlaylist(...args),
  clearPlaylistCache: (...args: unknown[]) => mockClearPlaylistCache(...args),
}))

vi.mock('@/repositories/playbackRepository', () => ({
  findPlayback: () => ({ track: null }),
  watchTrack: () => () => {},
}))

vi.mock('@/devices/clockDevice', () => ({
  nowMs: () => 1_700_000_000_000,
  startTimeout: (delayMs: number, onFire: () => void) => {
    const id = setTimeout(onFire, delayMs)
    return () => clearTimeout(id)
  },
}))

import { playlistsBloc } from '@/blocs/playlistsBloc'

function makeTrack(position: number, title: string, artist: string): PlaylistTrack {
  return {
    uri: `spotify:track:pl-${position}`,
    position,
    track: {
      id: `pl-${position}`,
      title,
      artist,
      album: 'Album',
      durationSeconds: 180,
      isAdvertisement: false,
      coverUrl: '',
    },
  }
}

const PLAYLIST: PlaylistSummary = {
  id: 'pl-1',
  name: 'Midnight Languages',
  uri: 'spotify:playlist:pl-1',
  coverUrl: '',
  ownerName: 'Willow',
  trackCount: 3,
  isLikedSongs: false,
  snapshotId: 'snap-v1',
}

describe('playlistsBloc track search & paced scanning', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockFindUserPlaylists.mockReset()
    mockFindPlaylistTracks.mockReset()
    mockPlayFromPlaylist.mockReset()
    mockClearPlaylistCache.mockReset()

    mockFindUserPlaylists.mockResolvedValue(ok({ items: [PLAYLIST], nextOffset: null, total: 1 }))
    mockPlayFromPlaylist.mockResolvedValue(ok(undefined))

    playlistsBloc.getState().open('spotify')
  })

  afterEach(() => {
    playlistsBloc.getState().close()
    vi.useRealTimers()
  })

  it('filters loaded tracks immediately and auto-scans remaining pages sequentially', async () => {
    const page1 = [makeTrack(0, 'Été de verre', 'Marc Delacroix')]
    const page2 = [...page1, makeTrack(1, 'Nuit d’été', 'Camille Laurent')]
    const page3 = [...page2, makeTrack(2, 'ضوء القمر', 'ليلى منصور')]

    mockFindPlaylistTracks
      .mockResolvedValueOnce(ok({ items: page1, nextOffset: 100, total: 3 }))
      .mockResolvedValueOnce(ok({ items: page2, nextOffset: 200, total: 3 }))
      .mockResolvedValueOnce(ok({ items: page3, nextOffset: null, total: 3 }))

    await playlistsBloc.getState().openDrawer()
    await playlistsBloc.getState().selectPlaylist(PLAYLIST)

    expect(playlistsBloc.getState().screenData.tracks).toHaveLength(1)
    expect(mockFindPlaylistTracks).toHaveBeenCalledWith('spotify', 'pl-1', {
      offset: 0,
      snapshotId: 'snap-v1',
    })

    playlistsBloc.getState().setTrackSearchQuery('قمر')
    expect(playlistsBloc.getState().screenData.filteredTracks).toHaveLength(0)
    expect(playlistsBloc.getState().uiState.trackScanStatus).toBe('scanning')

    // Debounce (250ms) triggers page 2 fetch
    await vi.advanceTimersByTimeAsync(250)
    expect(mockFindPlaylistTracks).toHaveBeenCalledTimes(2)
    expect(playlistsBloc.getState().screenData.filteredTracks).toHaveLength(0)

    // Pace delay (300ms) triggers page 3 fetch and finds Arabic match
    await vi.advanceTimersByTimeAsync(300)
    expect(mockFindPlaylistTracks).toHaveBeenCalledTimes(3)
    expect(playlistsBloc.getState().uiState.trackScanStatus).toBe('done')
    expect(playlistsBloc.getState().screenData.filteredTracks.map((m) => m.item.position)).toEqual([
      2,
    ])
  })

  it('pauses cleanly on 429 rate limit without losing loaded matches and supports resume', async () => {
    const page1 = [makeTrack(0, 'Été de verre', 'Marc Delacroix')]
    const page2 = [...page1, makeTrack(1, 'Nuit d’été', 'Camille Laurent')]

    mockFindPlaylistTracks
      .mockResolvedValueOnce(ok({ items: page1, nextOffset: 100, total: 2 }))
      .mockResolvedValueOnce(
        err('rateLimited', 'Spotify rate limit reached.', 429, { retryAfterSeconds: 6 }),
      )
      .mockResolvedValueOnce(ok({ items: page2, nextOffset: null, total: 2 }))

    await playlistsBloc.getState().openDrawer()
    await playlistsBloc.getState().selectPlaylist(PLAYLIST)

    playlistsBloc.getState().setTrackSearchQuery('ete')
    expect(playlistsBloc.getState().screenData.filteredTracks).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(250)
    expect(playlistsBloc.getState().uiState.trackScanStatus).toBe('pausedRateLimit')
    expect(playlistsBloc.getState().uiState.trackScanNotice).toContain('6s')
    // Existing match stays visible
    expect(playlistsBloc.getState().screenData.filteredTracks).toHaveLength(1)

    playlistsBloc.getState().resumeTrackScan()
    await vi.advanceTimersByTimeAsync(0)
    expect(playlistsBloc.getState().uiState.trackScanStatus).toBe('done')
    expect(playlistsBloc.getState().screenData.filteredTracks).toHaveLength(2)
  })

  it('cancels background scan when going back or clearing search', async () => {
    const page1 = [makeTrack(0, 'Été de verre', 'Marc Delacroix')]
    mockFindPlaylistTracks.mockResolvedValue(ok({ items: page1, nextOffset: 100, total: 200 }))

    await playlistsBloc.getState().openDrawer()
    await playlistsBloc.getState().selectPlaylist(PLAYLIST)

    playlistsBloc.getState().setTrackSearchQuery('ete')
    playlistsBloc.getState().backToPlaylists()

    await vi.advanceTimersByTimeAsync(1000)
    expect(mockFindPlaylistTracks).toHaveBeenCalledTimes(1)
  })

  it('passes the full loaded track list when playing a filtered Liked Song', async () => {
    const liked: PlaylistSummary = {
      ...PLAYLIST,
      id: LIKED_SONGS_PLAYLIST_ID,
      name: 'Liked Songs',
      uri: 'spotify:collection:tracks',
      isLikedSongs: true,
      snapshotId: null,
    }
    const tracks = [
      makeTrack(0, 'First Song', 'Artist A'),
      makeTrack(1, 'ضوء القمر', 'ليلى منصور'),
      makeTrack(2, 'Third Song', 'Artist C'),
    ]
    mockFindPlaylistTracks.mockResolvedValueOnce(ok({ items: tracks, nextOffset: null, total: 3 }))

    await playlistsBloc.getState().openDrawer()
    await playlistsBloc.getState().selectPlaylist(liked)
    playlistsBloc.getState().setTrackSearchQuery('قمر')

    const match = playlistsBloc.getState().screenData.filteredTracks[0]
    await playlistsBloc.getState().playTrack(match.item)

    expect(mockPlayFromPlaylist).toHaveBeenCalledWith(liked, {
      selected: tracks[1],
      loadedTracks: tracks,
      nowMs: 1_700_000_000_000,
    })
  })
})

import { create } from 'zustand'
import { sampleImagePixels } from '@/devices/paletteDevice'
import { playlistHue } from '@/models/playlist'
import { rgbToCss } from '@/models/track'
import { buildPaletteFromPixels } from '@/services/coverPaletteService'
import { nowMs, startTimeout } from '@/devices/clockDevice'
import type { AuthMode } from '@/models/auth'
import type { PlaylistSummary, PlaylistTrack, PlaylistTrackMatch } from '@/models/playlist'
import { findPlayback, watchTrack } from '@/repositories/playbackRepository'
import {
  clearPlaylistCache,
  findPlaylistTracks,
  findUserPlaylists,
  playFromPlaylist,
} from '@/repositories/playlistRepository'
import { filterPlaylistTracks } from '@/services/playlistSearchService'

export type PlaylistsLoadStatus = 'idle' | 'loading' | 'loaded' | 'needsReconnect' | 'error'
export type PlaylistTracksStatus =
  | 'idle'
  | 'loading'
  | 'loaded'
  | 'needsReconnect'
  | 'restricted'
  | 'error'
export type PlaylistTrackScanStatus =
  | 'idle'
  | 'scanning'
  | 'pausedRateLimit'
  | 'pausedQuota'
  | 'done'

const SEARCH_SCAN_DEBOUNCE_MS = 250
const SEARCH_SCAN_PACE_MS = 1000

interface PlaylistsState {
  screenData: {
    playlists: PlaylistSummary[]
    nextPlaylistsOffset: number | null
    selectedPlaylist: PlaylistSummary | null
    tracks: PlaylistTrack[]
    filteredTracks: PlaylistTrackMatch[]
    totalTracksCount: number
    nextTracksOffset: number | null
    activeTrackId: string | null
    /** The colour of the playlist being looked at on the quiet stage. */
    previewColor: string | null
  }
  uiState: {
    isOpen: boolean
    status: PlaylistsLoadStatus
    error: string | null
    isLoadingMorePlaylists: boolean
    tracksStatus: PlaylistTracksStatus
    tracksError: string | null
    isLoadingMoreTracks: boolean
    filterQuery: string
    trackSearchQuery: string
    trackScanStatus: PlaylistTrackScanStatus
    trackScanNotice: string | null
    playingUri: string | null
    playError: string | null
  }
  open: (mode: AuthMode) => void
  close: () => void
  openDrawer: () => Promise<void>
  /** Loads playlists for the quiet stage without opening the drawer. */
  loadShelf: () => Promise<void>
  previewPlaylist: (playlist: PlaylistSummary | null) => Promise<void>
  closeDrawer: () => void
  refreshPlaylists: () => Promise<void>
  loadMorePlaylists: () => Promise<void>
  selectPlaylist: (playlist: PlaylistSummary) => Promise<void>
  backToPlaylists: () => void
  loadMoreTracks: () => Promise<void>
  setFilterQuery: (query: string) => void
  setTrackSearchQuery: (query: string) => void
  stopTrackScan: () => void
  resumeTrackScan: () => void
  playPlaylist: (playlist: PlaylistSummary) => Promise<void>
  playTrack: (item: PlaylistTrack) => Promise<void>
  playSelectedPlaylist: () => Promise<void>
}

let currentMode: AuthMode | null = null
let playlistsRequestId = 0
let tracksRequestId = 0
let scanEpoch = 0
let previewId = 0
let stopTrackWatch: (() => void) | null = null
let stopScanTimer: (() => void) | null = null

function clearScanTimer(): void {
  stopScanTimer?.()
  stopScanTimer = null
}

export const playlistsBloc = create<PlaylistsState>((set, get) => {
  const cancelScan = (
    nextStatus: PlaylistTrackScanStatus = 'idle',
    notice: string | null = null,
  ) => {
    scanEpoch++
    clearScanTimer()
    set((state) => ({
      uiState: {
        ...state.uiState,
        trackScanStatus: nextStatus,
        trackScanNotice: notice,
      },
    }))
  }

  const runNextScanStep = async (epoch: number) => {
    clearScanTimer()
    if (epoch !== scanEpoch) return

    const mode = currentMode
    const { selectedPlaylist, nextTracksOffset } = get().screenData
    const { isOpen, trackSearchQuery, isLoadingMoreTracks } = get().uiState

    if (!mode || !selectedPlaylist || !isOpen || !trackSearchQuery.trim()) {
      cancelScan('idle', null)
      return
    }
    if (nextTracksOffset === null) {
      cancelScan('done', null)
      return
    }
    if (isLoadingMoreTracks) {
      stopScanTimer = startTimeout(SEARCH_SCAN_PACE_MS, () => {
        void runNextScanStep(epoch)
      })
      return
    }

    set((state) => ({
      uiState: { ...state.uiState, isLoadingMoreTracks: true },
    }))

    const result = await findPlaylistTracks(mode, selectedPlaylist.id, {
      offset: nextTracksOffset,
      snapshotId: selectedPlaylist.snapshotId,
    })

    if (epoch !== scanEpoch) {
      if (get().screenData.selectedPlaylist?.id === selectedPlaylist.id) {
        set((state) => ({
          uiState: { ...state.uiState, isLoadingMoreTracks: false },
        }))
      }
      return
    }

    if (!result.ok) {
      if (result.failure.kind === 'rateLimited') {
        const isQuota = Boolean(result.failure.isQuotaExceeded)
        const notice = isQuota
          ? 'Spotify app quota reached'
          : result.failure.retryAfterSeconds
            ? `Spotify limit · retry in ${result.failure.retryAfterSeconds}s`
            : 'Spotify limit'
        set((state) => ({
          uiState: {
            ...state.uiState,
            isLoadingMoreTracks: false,
            trackScanStatus: isQuota ? 'pausedQuota' : 'pausedRateLimit',
            trackScanNotice: notice,
          },
        }))
        return
      }
      set((state) => ({
        uiState: {
          ...state.uiState,
          isLoadingMoreTracks: false,
          trackScanStatus: 'idle',
          trackScanNotice: result.failure.message,
        },
      }))
      return
    }

    const latestQuery = get().uiState.trackSearchQuery
    const nextFiltered = filterPlaylistTracks(result.data.items, latestQuery)
    const finished = result.data.nextOffset === null

    set((state) => ({
      screenData: {
        ...state.screenData,
        tracks: result.data.items,
        filteredTracks: nextFiltered,
        totalTracksCount: result.data.total,
        nextTracksOffset: result.data.nextOffset,
      },
      uiState: {
        ...state.uiState,
        isLoadingMoreTracks: false,
        trackScanStatus: finished ? 'done' : 'scanning',
        trackScanNotice: null,
      },
    }))

    if (!finished && epoch === scanEpoch) {
      stopScanTimer = startTimeout(SEARCH_SCAN_PACE_MS, () => {
        void runNextScanStep(epoch)
      })
    }
  }

  const startScan = (delayMs: number) => {
    const epoch = ++scanEpoch
    clearScanTimer()
    set((state) => ({
      uiState: {
        ...state.uiState,
        trackScanStatus: 'scanning',
        trackScanNotice: null,
      },
    }))
    if (delayMs <= 0) {
      void runNextScanStep(epoch)
    } else {
      stopScanTimer = startTimeout(delayMs, () => {
        void runNextScanStep(epoch)
      })
    }
  }

  const loadPlaylists = async (forceRefresh = false) => {
    const mode = currentMode
    if (!mode) return
    const requestId = ++playlistsRequestId

    set((state) => ({
      uiState: {
        ...state.uiState,
        status: state.screenData.playlists.length > 0 && !forceRefresh ? 'loaded' : 'loading',
        error: null,
        playError: null,
      },
    }))

    const result = await findUserPlaylists(mode, { offset: 0, forceRefresh })
    if (requestId !== playlistsRequestId) return

    if (!result.ok) {
      const needsReconnect =
        result.failure.kind === 'forbidden' || result.failure.kind === 'unauthorized'
      set((state) => ({
        uiState: {
          ...state.uiState,
          status: needsReconnect ? 'needsReconnect' : 'error',
          error: result.failure.message,
        },
      }))
      return
    }

    set((state) => ({
      screenData: {
        ...state.screenData,
        playlists: result.data.items,
        nextPlaylistsOffset: result.data.nextOffset,
      },
      uiState: {
        ...state.uiState,
        status: 'loaded',
        error: null,
      },
    }))
  }

  return {
    screenData: {
      playlists: [],
      nextPlaylistsOffset: null,
      selectedPlaylist: null,
      tracks: [],
      filteredTracks: [],
      totalTracksCount: 0,
      nextTracksOffset: null,
      activeTrackId: null,
      previewColor: null,
    },
    uiState: {
      isOpen: false,
      status: 'idle',
      error: null,
      isLoadingMorePlaylists: false,
      tracksStatus: 'idle',
      tracksError: null,
      isLoadingMoreTracks: false,
      filterQuery: '',
      trackSearchQuery: '',
      trackScanStatus: 'idle',
      trackScanNotice: null,
      playingUri: null,
      playError: null,
    },

    open(mode: AuthMode) {
      if (currentMode !== mode) {
        clearPlaylistCache()
      }
      currentMode = mode
      stopTrackWatch?.()
      stopTrackWatch = watchTrack(({ track }) => {
        set((state) => ({
          screenData: { ...state.screenData, activeTrackId: track?.id ?? null },
        }))
      })
      const live = findPlayback()
      set((state) => ({
        screenData: { ...state.screenData, activeTrackId: live.track?.id ?? null },
      }))
    },

    close() {
      stopTrackWatch?.()
      stopTrackWatch = null
      clearScanTimer()
      currentMode = null
      playlistsRequestId++
      tracksRequestId++
      scanEpoch++
      clearPlaylistCache()
      set({
        screenData: {
          playlists: [],
          nextPlaylistsOffset: null,
          selectedPlaylist: null,
          tracks: [],
          filteredTracks: [],
          totalTracksCount: 0,
          nextTracksOffset: null,
          activeTrackId: null,
          previewColor: null,
        },
        uiState: {
          isOpen: false,
          status: 'idle',
          error: null,
          isLoadingMorePlaylists: false,
          tracksStatus: 'idle',
          tracksError: null,
          isLoadingMoreTracks: false,
          filterQuery: '',
          trackSearchQuery: '',
          trackScanStatus: 'idle',
          trackScanNotice: null,
          playingUri: null,
          playError: null,
        },
      })
    },

    async openDrawer() {
      set((state) => ({
        uiState: { ...state.uiState, isOpen: true, playError: null },
      }))
      const { status } = get().uiState
      if (status === 'idle' || status === 'error' || status === 'needsReconnect') {
        await loadPlaylists(false)
      }
    },

    async loadShelf() {
      if (get().uiState.status === 'idle') await loadPlaylists(false)
    },

    async previewPlaylist(playlist: PlaylistSummary | null) {
      const ownId = ++previewId
      const show = (previewColor: string | null) => {
        if (ownId !== previewId) return
        set((state) => ({ screenData: { ...state.screenData, previewColor } }))
      }
      if (!playlist) return show(null)
      if (playlist.isLikedSongs) return show('rgb(160, 90, 216)')
      const pixels = playlist.coverUrl ? await sampleImagePixels(playlist.coverUrl) : null
      show(
        pixels
          ? rgbToCss(buildPaletteFromPixels(pixels)[0])
          : `hsl(${playlistHue(playlist.name)}, 60%, 45%)`,
      )
    },

    closeDrawer() {
      if (get().uiState.trackScanStatus === 'scanning') {
        cancelScan('idle', null)
      }
      set((state) => ({
        uiState: { ...state.uiState, isOpen: false, playError: null },
      }))
    },

    async refreshPlaylists() {
      clearPlaylistCache({ includePersistent: true })
      const selected = get().screenData.selectedPlaylist
      if (selected) {
        await get().selectPlaylist(selected)
      }
      await loadPlaylists(true)
    },

    async loadMorePlaylists() {
      const mode = currentMode
      const { nextPlaylistsOffset } = get().screenData
      if (!mode || nextPlaylistsOffset === null || get().uiState.isLoadingMorePlaylists) return

      set((state) => ({
        uiState: { ...state.uiState, isLoadingMorePlaylists: true },
      }))
      const result = await findUserPlaylists(mode, { offset: nextPlaylistsOffset })
      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            isLoadingMorePlaylists: false,
            playError: result.failure.message,
          },
        }))
        return
      }
      set((state) => ({
        screenData: {
          ...state.screenData,
          playlists: result.data.items,
          nextPlaylistsOffset: result.data.nextOffset,
        },
        uiState: { ...state.uiState, isLoadingMorePlaylists: false },
      }))
    },

    async selectPlaylist(playlist: PlaylistSummary) {
      const mode = currentMode
      if (!mode) return
      const requestId = ++tracksRequestId
      scanEpoch++
      clearScanTimer()

      set((state) => ({
        screenData: {
          ...state.screenData,
          selectedPlaylist: playlist,
          tracks: [],
          filteredTracks: [],
          totalTracksCount: playlist.trackCount ?? 0,
          nextTracksOffset: null,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'loading',
          tracksError: null,
          isLoadingMoreTracks: false,
          trackSearchQuery: '',
          trackScanStatus: 'idle',
          trackScanNotice: null,
          playError: null,
        },
      }))

      const result = await findPlaylistTracks(mode, playlist.id, {
        offset: 0,
        snapshotId: playlist.snapshotId,
      })
      if (requestId !== tracksRequestId) return

      if (!result.ok) {
        const nextStatus: PlaylistTracksStatus =
          result.failure.kind === 'notFound'
            ? 'restricted'
            : result.failure.kind === 'forbidden' || result.failure.kind === 'unauthorized'
              ? 'needsReconnect'
              : 'error'
        set((state) => ({
          uiState: {
            ...state.uiState,
            tracksStatus: nextStatus,
            tracksError: result.failure.message,
          },
        }))
        return
      }

      const query = get().uiState.trackSearchQuery
      set((state) => ({
        screenData: {
          ...state.screenData,
          tracks: result.data.items,
          filteredTracks: filterPlaylistTracks(result.data.items, query),
          totalTracksCount: result.data.total,
          nextTracksOffset: result.data.nextOffset,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'loaded',
          tracksError: null,
          trackScanStatus: result.data.nextOffset === null ? 'done' : 'idle',
        },
      }))
    },

    backToPlaylists() {
      tracksRequestId++
      scanEpoch++
      clearScanTimer()
      set((state) => ({
        screenData: {
          ...state.screenData,
          selectedPlaylist: null,
          tracks: [],
          filteredTracks: [],
          totalTracksCount: 0,
          nextTracksOffset: null,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'idle',
          tracksError: null,
          isLoadingMoreTracks: false,
          trackSearchQuery: '',
          trackScanStatus: 'idle',
          trackScanNotice: null,
          playError: null,
        },
      }))
    },

    async loadMoreTracks() {
      const mode = currentMode
      const { selectedPlaylist, nextTracksOffset } = get().screenData
      if (
        !mode ||
        !selectedPlaylist ||
        nextTracksOffset === null ||
        get().uiState.isLoadingMoreTracks
      ) {
        return
      }

      set((state) => ({
        uiState: { ...state.uiState, isLoadingMoreTracks: true },
      }))
      const result = await findPlaylistTracks(mode, selectedPlaylist.id, {
        offset: nextTracksOffset,
        snapshotId: selectedPlaylist.snapshotId,
      })
      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            isLoadingMoreTracks: false,
            playError: result.failure.message,
          },
        }))
        return
      }
      const query = get().uiState.trackSearchQuery
      set((state) => ({
        screenData: {
          ...state.screenData,
          tracks: result.data.items,
          filteredTracks: filterPlaylistTracks(result.data.items, query),
          totalTracksCount: result.data.total,
          nextTracksOffset: result.data.nextOffset,
        },
        uiState: {
          ...state.uiState,
          isLoadingMoreTracks: false,
          trackScanStatus: result.data.nextOffset === null ? 'done' : state.uiState.trackScanStatus,
        },
      }))
    },

    setFilterQuery(query: string) {
      set((state) => ({
        uiState: { ...state.uiState, filterQuery: query },
      }))
    },

    setTrackSearchQuery(query: string) {
      const { tracks, nextTracksOffset } = get().screenData
      const { trackScanStatus } = get().uiState
      const filtered = filterPlaylistTracks(tracks, query)

      set((state) => ({
        screenData: {
          ...state.screenData,
          filteredTracks: filtered,
        },
        uiState: {
          ...state.uiState,
          trackSearchQuery: query,
        },
      }))

      if (!query.trim()) {
        cancelScan(nextTracksOffset === null ? 'done' : 'idle', null)
        return
      }

      if (nextTracksOffset === null) {
        cancelScan('done', null)
        return
      }

      // Keep an active scan or explicit rate-limit pause intact while typing.
      if (
        trackScanStatus === 'scanning' ||
        trackScanStatus === 'pausedRateLimit' ||
        trackScanStatus === 'pausedQuota'
      ) {
        return
      }

      startScan(SEARCH_SCAN_DEBOUNCE_MS)
    },

    stopTrackScan() {
      cancelScan('idle', null)
    },

    resumeTrackScan() {
      const { selectedPlaylist, nextTracksOffset } = get().screenData
      const { trackSearchQuery } = get().uiState
      if (!selectedPlaylist || nextTracksOffset === null || !trackSearchQuery.trim()) return
      startScan(0)
    },

    async playPlaylist(playlist: PlaylistSummary) {
      const mode = currentMode
      if (!mode) return

      set((state) => ({
        uiState: { ...state.uiState, playingUri: playlist.uri, playError: null },
      }))

      let loadedTracks: PlaylistTrack[] | undefined
      if (playlist.isLikedSongs) {
        const tracksResult = await findPlaylistTracks(mode, playlist.id, { offset: 0 })
        if (!tracksResult.ok) {
          set((state) => ({
            uiState: {
              ...state.uiState,
              playingUri: null,
              playError: tracksResult.failure.message,
            },
          }))
          return
        }
        loadedTracks = tracksResult.data.items
      }

      const result = await playFromPlaylist(playlist, {
        loadedTracks,
        nowMs: nowMs(),
      })

      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            playingUri: null,
            playError: result.failure.message,
          },
        }))
        return
      }

      set((state) => ({
        uiState: { ...state.uiState, playingUri: null, isOpen: false, playError: null },
      }))
    },

    async playTrack(item: PlaylistTrack) {
      const { selectedPlaylist, tracks } = get().screenData
      if (!selectedPlaylist) return

      if (get().uiState.trackScanStatus === 'scanning') {
        cancelScan('idle', null)
      }

      set((state) => ({
        uiState: { ...state.uiState, playingUri: item.uri, playError: null },
      }))

      // Always pass the full loaded track list so Liked Songs keeps natural queue order.
      const result = await playFromPlaylist(selectedPlaylist, {
        selected: item,
        loadedTracks: tracks,
        nowMs: nowMs(),
      })

      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            playingUri: null,
            playError: result.failure.message,
          },
        }))
        return
      }

      set((state) => ({
        uiState: { ...state.uiState, playingUri: null, isOpen: false, playError: null },
      }))
    },

    async playSelectedPlaylist() {
      const { selectedPlaylist, tracks } = get().screenData
      if (!selectedPlaylist) return

      if (get().uiState.trackScanStatus === 'scanning') {
        cancelScan('idle', null)
      }

      set((state) => ({
        uiState: { ...state.uiState, playingUri: selectedPlaylist.uri, playError: null },
      }))

      const result = await playFromPlaylist(selectedPlaylist, {
        loadedTracks: tracks,
        nowMs: nowMs(),
      })

      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            playingUri: null,
            playError: result.failure.message,
          },
        }))
        return
      }

      set((state) => ({
        uiState: { ...state.uiState, playingUri: null, isOpen: false, playError: null },
      }))
    },
  }
})

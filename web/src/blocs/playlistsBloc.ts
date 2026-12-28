import { create } from 'zustand'
import { nowMs } from '@/devices/clockDevice'
import type { AuthMode } from '@/models/auth'
import type { PlaylistSummary, PlaylistTrack } from '@/models/playlist'
import { findPlayback, watchTrack } from '@/repositories/playbackRepository'
import {
  clearPlaylistCache,
  findPlaylistTracks,
  findUserPlaylists,
  playFromPlaylist,
} from '@/repositories/playlistRepository'

export type PlaylistsLoadStatus = 'idle' | 'loading' | 'loaded' | 'needsReconnect' | 'error'
export type PlaylistTracksStatus =
  | 'idle'
  | 'loading'
  | 'loaded'
  | 'needsReconnect'
  | 'restricted'
  | 'error'

interface PlaylistsState {
  screenData: {
    playlists: PlaylistSummary[]
    nextPlaylistsOffset: number | null
    selectedPlaylist: PlaylistSummary | null
    tracks: PlaylistTrack[]
    nextTracksOffset: number | null
    activeTrackId: string | null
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
    playingUri: string | null
    playError: string | null
  }
  open: (mode: AuthMode) => void
  close: () => void
  openDrawer: () => Promise<void>
  closeDrawer: () => void
  refreshPlaylists: () => Promise<void>
  loadMorePlaylists: () => Promise<void>
  selectPlaylist: (playlist: PlaylistSummary) => Promise<void>
  backToPlaylists: () => void
  loadMoreTracks: () => Promise<void>
  setFilterQuery: (query: string) => void
  playPlaylist: (playlist: PlaylistSummary) => Promise<void>
  playTrack: (item: PlaylistTrack) => Promise<void>
  playSelectedPlaylist: () => Promise<void>
}

let currentMode: AuthMode | null = null
let playlistsRequestId = 0
let tracksRequestId = 0
let stopTrackWatch: (() => void) | null = null

export const playlistsBloc = create<PlaylistsState>((set, get) => {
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
      nextTracksOffset: null,
      activeTrackId: null,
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
      currentMode = null
      playlistsRequestId++
      tracksRequestId++
      clearPlaylistCache()
      set({
        screenData: {
          playlists: [],
          nextPlaylistsOffset: null,
          selectedPlaylist: null,
          tracks: [],
          nextTracksOffset: null,
          activeTrackId: null,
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

    closeDrawer() {
      set((state) => ({
        uiState: { ...state.uiState, isOpen: false, playError: null },
      }))
    },

    async refreshPlaylists() {
      clearPlaylistCache()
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

      set((state) => ({
        screenData: {
          ...state.screenData,
          selectedPlaylist: playlist,
          tracks: [],
          nextTracksOffset: null,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'loading',
          tracksError: null,
          isLoadingMoreTracks: false,
          playError: null,
        },
      }))

      const result = await findPlaylistTracks(mode, playlist.id, { offset: 0 })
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

      set((state) => ({
        screenData: {
          ...state.screenData,
          tracks: result.data.items,
          nextTracksOffset: result.data.nextOffset,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'loaded',
          tracksError: null,
        },
      }))
    },

    backToPlaylists() {
      tracksRequestId++
      set((state) => ({
        screenData: {
          ...state.screenData,
          selectedPlaylist: null,
          tracks: [],
          nextTracksOffset: null,
        },
        uiState: {
          ...state.uiState,
          tracksStatus: 'idle',
          tracksError: null,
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
      set((state) => ({
        screenData: {
          ...state.screenData,
          tracks: result.data.items,
          nextTracksOffset: result.data.nextOffset,
        },
        uiState: { ...state.uiState, isLoadingMoreTracks: false },
      }))
    },

    setFilterQuery(query: string) {
      set((state) => ({
        uiState: { ...state.uiState, filterQuery: query },
      }))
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

      set((state) => ({
        uiState: { ...state.uiState, playingUri: item.uri, playError: null },
      }))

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

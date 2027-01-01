import { create } from 'zustand'
import {
  isDocumentVisible,
  nowMs,
  startAnimationLoop,
  startInterval,
  startTimeout,
  watchFocus,
  watchVisibility,
} from '@/devices/clockDevice'
import { prefersReducedMotion, watchReducedMotion } from '@/devices/motionDevice'
import { sampleImagePixels } from '@/devices/paletteDevice'
import type { AuthMode } from '@/models/auth'
import { DEFAULT_PALETTE, type CoverPalette, type Track } from '@/models/track'
import { findDemoPalette } from '@/repositories/demoRepository'
import {
  advancePlaybackClock,
  commitLiveVolume,
  findPlayback,
  previewLiveVolume,
  refreshSpotifyPlayback,
  resetPlayback,
  seekLivePlayback,
  skipLiveNext,
  skipLivePrevious,
  toggleLivePlayback,
  watchPlayback,
  type LivePlayback,
} from '@/repositories/playbackRepository'
import { buildPaletteFromPixels } from '@/services/coverPaletteService'
import { pollDelayMs } from '@/services/playbackPollingService'

export type PlaybackStatus = 'idle' | 'noDevice' | 'advertisement' | 'ready' | 'error'

/** How often to check whether a poll is due (see `pollDelayMs`). */
const POLL_CHECK_MS = 500
/** Longer cooldowns are worth telling the listener about. */
const NOTICE_COOLDOWN_SECONDS = 30
const VOLUME_SHOW_MS = 1100
/** Matches Flutter's `AppMotion.positionInterval` (100ms) for the seek bar. */
const POSITION_EMIT_INTERVAL_MS = 100

interface PlaybackState {
  screenData: {
    mode: AuthMode | null
    track: Track | null
    isPlaying: boolean
    positionSeconds: number
    durationSeconds: number
    volume: number
    palette: CoverPalette
    sweepCount: number
    sweepDirection: -1 | 1
  }
  uiState: {
    status: PlaybackStatus
    error: string | null
    notice: string | null
    showVolumeRing: boolean
    reducedMotion: boolean
  }
  open: (mode: AuthMode) => void
  close: () => void
  togglePlayback: () => Promise<void>
  skipNext: () => Promise<void>
  skipPrevious: () => Promise<void>
  seek: (seconds: number) => Promise<void>
  changeVolume: (delta: number) => Promise<void>
  clearNotice: () => void
}

let stopLoop: (() => void) | null = null
let stopPoll: (() => void) | null = null
let stopVolumeTimer: (() => void) | null = null
let stopVolumeCommitTimer: (() => void) | null = null
let stopNoticeTimer: (() => void) | null = null
let stopSkipTimer: (() => void) | null = null
let stopSkipRetryTimer: (() => void) | null = null
let stopMotionWatch: (() => void) | null = null
let stopVisibilityWatch: (() => void) | null = null
let stopFocusWatch: (() => void) | null = null
let stopPlaybackWatch: (() => void) | null = null

let lastPaletteUrl = ''
let lastPositionEmitMs = 0
let isPolling = false
let lastPollAtMs = 0
let lastActiveAtMs = 0
let toldAboutLimit = false

function cleanup(): void {
  stopLoop?.()
  stopPoll?.()
  stopVolumeTimer?.()
  stopVolumeCommitTimer?.()
  stopNoticeTimer?.()
  stopSkipTimer?.()
  stopSkipRetryTimer?.()
  stopMotionWatch?.()
  stopVisibilityWatch?.()
  stopFocusWatch?.()
  stopPlaybackWatch?.()
  stopLoop = null
  stopPoll = null
  stopVolumeTimer = null
  stopVolumeCommitTimer = null
  stopNoticeTimer = null
  stopSkipTimer = null
  stopSkipRetryTimer = null
  stopMotionWatch = null
  stopVisibilityWatch = null
  stopFocusWatch = null
  stopPlaybackWatch = null
}

function deriveStatus(live: LivePlayback): PlaybackStatus {
  if (!live.mode) return 'idle'
  if (!live.isDeviceActive || !live.track) return 'noDevice'
  if (live.track.isAdvertisement) return 'advertisement'
  return 'ready'
}

export const playbackBloc = create<PlaybackState>((set, get) => {
  const showNotice = (message: string) => {
    stopNoticeTimer?.()
    set((state) => ({ uiState: { ...state.uiState, notice: message } }))
    stopNoticeTimer = startTimeout(4000, () => {
      set((state) => ({ uiState: { ...state.uiState, notice: null } }))
    })
  }

  const updatePaletteIfNeeded = async (coverUrl: string) => {
    if (!coverUrl || coverUrl === lastPaletteUrl) return
    lastPaletteUrl = coverUrl
    const pixels = await sampleImagePixels(coverUrl)
    if (!pixels || lastPaletteUrl !== coverUrl) return
    const palette = buildPaletteFromPixels(pixels)
    set((state) => ({
      screenData: { ...state.screenData, palette },
    }))
  }

  const syncFromRepository = (live: LivePlayback) => {
    const prev = get().screenData
    const prevUi = get().uiState
    const nextStatus =
      live.mode === 'spotify' && prevUi.status === 'idle' && !live.track
        ? 'idle'
        : deriveStatus(live)

    const structuralChange =
      prev.mode !== live.mode ||
      prev.track?.id !== live.track?.id ||
      prev.isPlaying !== live.isPlaying ||
      prev.durationSeconds !== live.durationSeconds ||
      prev.volume !== live.volume ||
      prevUi.status !== nextStatus ||
      prevUi.error !== null

    const now = nowMs()
    const jumped = Math.abs(live.positionSeconds - prev.positionSeconds) > 0.25

    // Throttle smooth position ticks to 10fps (100ms) for SeekBar while keeping
    // structural changes and user seeks immediate.
    if (!structuralChange && !jumped && now - lastPositionEmitMs < POSITION_EMIT_INTERVAL_MS) {
      return
    }
    lastPositionEmitMs = now

    set((state) => ({
      screenData: {
        ...state.screenData,
        mode: live.mode,
        track: live.track,
        isPlaying: live.isPlaying,
        positionSeconds: live.positionSeconds,
        durationSeconds: live.durationSeconds,
        volume: live.volume,
      },
      uiState: {
        ...state.uiState,
        status: nextStatus,
        error: null,
      },
    }))
    if (live.mode === 'spotify' && live.track?.coverUrl) {
      void updatePaletteIfNeeded(live.track.coverUrl)
    }
  }

  const pollSpotify = async () => {
    if (isPolling || findPlayback().mode !== 'spotify' || !isDocumentVisible()) return
    isPolling = true
    lastPollAtMs = nowMs()
    const result = await refreshSpotifyPlayback()
    isPolling = false

    if (findPlayback().mode !== 'spotify') return
    if (!result.ok) {
      // During a transient Spotify 429 cooldown, keep the local interpolated clock
      // and lyrics running undisturbed instead of replacing the screen with an error.
      if (result.failure.kind === 'rateLimited' && get().screenData.track) {
        const isLong =
          result.failure.isQuotaExceeded ||
          (result.failure.retryAfterSeconds ?? 0) >= NOTICE_COOLDOWN_SECONDS
        if (isLong && !toldAboutLimit) {
          toldAboutLimit = true
          showNotice(result.failure.message)
        }
        return
      }
      set((state) => ({
        uiState: {
          ...state.uiState,
          status: 'error',
          error: result.failure.message,
        },
      }))
      return
    }
    toldAboutLimit = false
    // Spotify answered: with nothing playing, stop showing "connecting".
    if (get().uiState.status === 'idle') {
      set((state) => ({
        uiState: { ...state.uiState, status: deriveStatus(findPlayback()) },
      }))
    }
  }

  return {
    screenData: {
      mode: null,
      track: null,
      isPlaying: false,
      positionSeconds: 0,
      durationSeconds: 0,
      volume: 0.8,
      palette: DEFAULT_PALETTE,
      sweepCount: 0,
      sweepDirection: 1,
    },
    uiState: {
      status: 'idle',
      error: null,
      notice: null,
      showVolumeRing: false,
      reducedMotion: false,
    },

    open(mode: AuthMode) {
      cleanup()
      lastPaletteUrl = ''
      lastPositionEmitMs = 0
      lastPollAtMs = 0
      lastActiveAtMs = nowMs()
      toldAboutLimit = false

      const reduced = prefersReducedMotion()
      stopMotionWatch = watchReducedMotion((nextReduced) => {
        set((state) => ({ uiState: { ...state.uiState, reducedMotion: nextReduced } }))
      })

      set({
        screenData: {
          mode,
          track: null,
          isPlaying: false,
          positionSeconds: 0,
          durationSeconds: 0,
          volume: 0.8,
          palette: mode === 'demo' ? findDemoPalette() : DEFAULT_PALETTE,
          sweepCount: 0,
          sweepDirection: 1,
        },
        uiState: {
          status: 'idle',
          error: null,
          notice: null,
          showVolumeRing: false,
          reducedMotion: reduced,
        },
      })

      stopPlaybackWatch = watchPlayback(syncFromRepository)
      resetPlayback(mode, nowMs())

      if (mode === 'spotify') {
        void pollSpotify()
        stopPoll = startInterval(POLL_CHECK_MS, () => {
          const live = findPlayback()
          const now = nowMs()
          if (live.isPlaying) lastActiveAtMs = now
          const delay = pollDelayMs({ ...live, quietForMs: now - lastActiveAtMs })
          if (now - lastPollAtMs >= delay) void pollSpotify()
        })
        const welcomeBack = () => {
          lastActiveAtMs = nowMs()
          void pollSpotify()
        }
        stopFocusWatch = watchFocus(welcomeBack)
        stopVisibilityWatch = watchVisibility((visible) => {
          if (visible) welcomeBack()
        })
      }

      stopLoop = startAnimationLoop(() => {
        if (!isDocumentVisible()) return
        advancePlaybackClock(nowMs())
      })
    },

    close() {
      cleanup()
      resetPlayback(null, nowMs())
      set((state) => ({
        screenData: { ...state.screenData, mode: null, track: null, isPlaying: false },
        uiState: { ...state.uiState, status: 'idle', error: null, notice: null },
      }))
    },

    async togglePlayback() {
      const result = await toggleLivePlayback(nowMs())
      if (!result.ok) {
        showNotice(result.failure.message)
      }
    },

    async skipNext() {
      set((state) => ({
        screenData: {
          ...state.screenData,
          sweepCount: state.screenData.sweepCount + 1,
          sweepDirection: 1,
        },
      }))
      const result = await skipLiveNext(nowMs())
      if (!result.ok) {
        showNotice(result.failure.message)
        return
      }
      if (get().screenData.mode === 'spotify') {
        stopSkipTimer?.()
        stopSkipRetryTimer?.()
        stopSkipTimer = startTimeout(350, () => void pollSpotify())
        stopSkipRetryTimer = startTimeout(950, () => void pollSpotify())
      }
    },

    async skipPrevious() {
      set((state) => ({
        screenData: {
          ...state.screenData,
          sweepCount: state.screenData.sweepCount + 1,
          sweepDirection: -1,
        },
      }))
      const result = await skipLivePrevious(nowMs())
      if (!result.ok) {
        showNotice(result.failure.message)
        return
      }
      if (get().screenData.mode === 'spotify') {
        stopSkipTimer?.()
        stopSkipRetryTimer?.()
        stopSkipTimer = startTimeout(350, () => void pollSpotify())
        stopSkipRetryTimer = startTimeout(950, () => void pollSpotify())
      }
    },

    async seek(seconds: number) {
      const result = await seekLivePlayback(seconds, nowMs())
      if (!result.ok) {
        showNotice(result.failure.message)
      }
    },

    async changeVolume(delta: number) {
      previewLiveVolume(delta, nowMs())
      stopVolumeTimer?.()
      set((state) => ({
        uiState: { ...state.uiState, showVolumeRing: true },
      }))
      stopVolumeTimer = startTimeout(VOLUME_SHOW_MS, () => {
        set((state) => ({
          uiState: { ...state.uiState, showVolumeRing: false },
        }))
      })
      // Debounce Spotify HTTP volume writes so dragging/scrolling stays 60fps & avoids 429s.
      stopVolumeCommitTimer?.()
      stopVolumeCommitTimer = startTimeout(300, () => {
        void commitLiveVolume(nowMs()).then((result) => {
          if (!result.ok) showNotice(result.failure.message)
        })
      })
    },

    clearNotice() {
      stopNoticeTimer?.()
      set((state) => ({ uiState: { ...state.uiState, notice: null } }))
    },
  }
})

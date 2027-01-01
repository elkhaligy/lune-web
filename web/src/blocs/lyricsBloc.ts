import { create } from 'zustand'
import { nowMs } from '@/devices/clockDevice'
import type { AuthMode } from '@/models/auth'
import type { Lyrics, SingingState } from '@/models/lyrics'
import type { Track } from '@/models/track'
import { findAiEnabled, findTargetLanguage } from '@/repositories/authRepository'
import { findDemoLyrics } from '@/repositories/demoRepository'
import { findCachedLyrics, saveCachedLyrics } from '@/repositories/lyricsRepository'
import {
  findPlayback,
  resumeLivePlayback,
  seekLivePlayback,
  watchPlayback,
  watchTrack,
  type LivePlayback,
} from '@/repositories/playbackRepository'
import { findBestLyrics, translateLyricsLines } from '@/services/lyricsService'
import {
  buildSecondsPerSyllable,
  buildSinging,
  isWordTimed,
} from '@/services/singingService'

export type LyricsStatus = 'idle' | 'loading' | 'loaded' | 'notFound' | 'error'

const EMPTY_SINGING: SingingState = {
  lineIndex: null,
  sungShare: 0,
  repeatFromSeconds: null,
}
const LOOP_REPEAT_COOLDOWN_MS = 600

interface LyricsState {
  screenData: {
    trackId: string | null
    lyrics: Lyrics | null
    singing: SingingState
    isWordTimed: boolean
    loopedLineIndex: number | null
    secondsPerSyllable: number
  }
  uiState: {
    status: LyricsStatus
    error: string | null
    isTranslating: boolean
    translationError: string | null
    showTranslation: boolean
    isManualScrolling: boolean
  }
  open: () => void
  close: () => void
  selectLine: (lineIndex: number) => void
  stepLine: (delta: -1 | 1) => void
  retryLyrics: () => Promise<void>
  retryTranslation: () => Promise<void>
  toggleTranslation: () => void
  toggleLoop: () => void
  setManualScrolling: (manual: boolean) => void
}

let activeRequestId = 0
let lastRepeatAtMs = 0
let stopTrackWatch: (() => void) | null = null
let stopPlaybackWatch: (() => void) | null = null

export const lyricsBloc = create<LyricsState>((set, get) => {
  const clearLyrics = () => {
    activeRequestId++
    set((state) => ({
      screenData: {
        trackId: null,
        lyrics: null,
        singing: EMPTY_SINGING,
        isWordTimed: false,
        loopedLineIndex: null,
        secondsPerSyllable: 0.35,
      },
      uiState: {
        ...state.uiState,
        status: 'idle',
        error: null,
        isTranslating: false,
        translationError: null,
        isManualScrolling: false,
      },
    }))
  }

  /** Only the newest translation may land, however fast the settings are flipped. */
  let translationId = 0

  const translateTrack = async (track: Track, requestId: number) => {
    const ownTranslationId = ++translationId
    const { lyrics } = get().screenData
    if (!lyrics) return
    const targetLanguage = findTargetLanguage()

    set((state) => ({
      uiState: { ...state.uiState, isTranslating: true, translationError: null },
    }))

    const translatedResult = await translateLyricsLines(
      lyrics,
      track,
      targetLanguage,
      findAiEnabled(),
    )
    if (requestId !== activeRequestId || ownTranslationId !== translationId) return

    if (!translatedResult.ok) {
      set((state) => ({
        uiState: {
          ...state.uiState,
          isTranslating: false,
          translationError: translatedResult.failure.message,
        },
      }))
      return
    }

    // Google is only a stand-in: leave it unsaved so the next play asks the AI again.
    if (translatedResult.data.translationSource === 'ai') {
      saveCachedLyrics(track.id, translatedResult.data, targetLanguage)
    }
    set((state) => ({
      screenData: { ...state.screenData, lyrics: translatedResult.data },
      uiState: { ...state.uiState, isTranslating: false, translationError: null },
    }))
  }

  const loadForTrack = async (track: Track | null, mode: AuthMode | null) => {
    if (!mode || !track || track.isAdvertisement) {
      clearLyrics()
      return
    }

    const requestId = ++activeRequestId

    if (mode === 'demo') {
      const demoLyrics = findDemoLyrics()
      set((state) => ({
        screenData: {
          trackId: track.id,
          lyrics: demoLyrics,
          singing: EMPTY_SINGING,
          isWordTimed: isWordTimed(demoLyrics),
          loopedLineIndex: null,
          secondsPerSyllable: buildSecondsPerSyllable(demoLyrics),
        },
        uiState: {
          ...state.uiState,
          status: 'loaded',
          error: null,
          isTranslating: false,
          translationError: null,
          isManualScrolling: false,
        },
      }))
      syncWithPlayback(findPlayback())
      return
    }

    const targetLanguage = findTargetLanguage()
    const cached = findCachedLyrics(track.id, targetLanguage)
    if (cached) {
      const aiEnabled = findAiEnabled()
      // Also upgrades Google translations that older versions saved.
      const needsTranslation = !aiEnabled || cached.translationSource !== 'ai'
      // With AI off, a saved AI translation must not show while Google answers.
      const shown =
        aiEnabled || cached.translationSource !== 'ai'
          ? cached
          : {
              ...cached,
              translationSource: undefined,
              lines: cached.lines.map((line) => ({ ...line, translation: '' })),
            }
      set((state) => ({
        screenData: {
          trackId: track.id,
          lyrics: shown,
          singing: EMPTY_SINGING,
          isWordTimed: isWordTimed(shown),
          loopedLineIndex: null,
          secondsPerSyllable: buildSecondsPerSyllable(shown),
        },
        uiState: {
          ...state.uiState,
          status: 'loaded',
          error: null,
          isTranslating: needsTranslation,
          translationError: null,
          isManualScrolling: false,
        },
      }))
      syncWithPlayback(findPlayback())
      if (needsTranslation) {
        await translateTrack(track, requestId)
      }
      return
    }

    set((state) => ({
      screenData: {
        trackId: track.id,
        lyrics: null,
        singing: EMPTY_SINGING,
        isWordTimed: false,
        loopedLineIndex: null,
        secondsPerSyllable: 0.35,
      },
      uiState: {
        ...state.uiState,
        status: 'loading',
        error: null,
        isTranslating: false,
        translationError: null,
        isManualScrolling: false,
      },
    }))

    const found = await findBestLyrics(track)
    if (requestId !== activeRequestId) return

    if (!found.ok) {
      set((state) => ({
        uiState: {
          ...state.uiState,
          status: found.failure.kind === 'notFound' ? 'notFound' : 'error',
          error: found.failure.message,
        },
      }))
      return
    }

    const lyrics = found.data
    saveCachedLyrics(track.id, lyrics, targetLanguage)
    set((state) => ({
      screenData: {
        trackId: track.id,
        lyrics,
        singing: EMPTY_SINGING,
        isWordTimed: isWordTimed(lyrics),
        loopedLineIndex: null,
        secondsPerSyllable: buildSecondsPerSyllable(lyrics),
      },
      uiState: {
        ...state.uiState,
        status: 'loaded',
        error: null,
        isTranslating: true,
        translationError: null,
      },
    }))
    syncWithPlayback(findPlayback())
    await translateTrack(track, requestId)
  }

  const syncWithPlayback = (live: LivePlayback) => {
    const { lyrics, secondsPerSyllable, loopedLineIndex, singing: prev } = get().screenData
    if (!lyrics || !lyrics.isTimed) return

    const next = buildSinging(lyrics, {
      positionSeconds: live.positionSeconds,
      songDurationSeconds: live.durationSeconds,
      secondsPerSyllable,
      loopedLineIndex: live.isPlaying ? loopedLineIndex : null,
    })

    if (
      next.lineIndex !== prev.lineIndex ||
      Math.abs(next.sungShare - prev.sungShare) > 0.0002 ||
      next.repeatFromSeconds !== prev.repeatFromSeconds
    ) {
      set((state) => ({
        screenData: { ...state.screenData, singing: next },
      }))
    }

    if (next.repeatFromSeconds !== null) {
      const now = nowMs()
      if (now - lastRepeatAtMs > LOOP_REPEAT_COOLDOWN_MS) {
        lastRepeatAtMs = now
        void seekLivePlayback(next.repeatFromSeconds, now)
      }
    }
  }

  return {
    screenData: {
      trackId: null,
      lyrics: null,
      singing: EMPTY_SINGING,
      isWordTimed: false,
      loopedLineIndex: null,
      secondsPerSyllable: 0.35,
    },
    uiState: {
      status: 'idle',
      error: null,
      isTranslating: false,
      translationError: null,
      showTranslation: true,
      isManualScrolling: false,
    },

    open() {
      stopTrackWatch?.()
      stopPlaybackWatch?.()
      stopTrackWatch = watchTrack(({ track, mode }) => {
        void loadForTrack(track, mode)
      })
      stopPlaybackWatch = watchPlayback(syncWithPlayback)

      const live = findPlayback()
      if (live.track && live.mode) {
        void loadForTrack(live.track, live.mode)
      }
    },

    close() {
      stopTrackWatch?.()
      stopPlaybackWatch?.()
      stopTrackWatch = null
      stopPlaybackWatch = null
      clearLyrics()
    },

    selectLine(lineIndex: number) {
      const { lyrics } = get().screenData
      if (!lyrics || !lyrics.isTimed) return
      const index = Math.max(0, Math.min(lyrics.lines.length - 1, lineIndex))
      const startSeconds = lyrics.lines[index]?.startSeconds
      if (startSeconds === null || startSeconds === undefined) return
      // Optimistically jump active line on frame 0 so the wave begins immediately.
      set((state) => ({
        screenData: {
          ...state.screenData,
          singing: { lineIndex: index, sungShare: 0, repeatFromSeconds: null },
        },
        uiState: { ...state.uiState, isManualScrolling: false },
      }))
      void seekLivePlayback(startSeconds, nowMs())
      void resumeLivePlayback(nowMs())
    },

    stepLine(delta: -1 | 1) {
      const current = get().screenData.singing.lineIndex ?? 0
      get().selectLine(current + delta)
    },

    async retryLyrics() {
      const live = findPlayback()
      await loadForTrack(live.track, live.mode)
    },

    async retryTranslation() {
      const live = findPlayback()
      if (!live.track) return
      await translateTrack(live.track, activeRequestId)
    },

    toggleTranslation() {
      set((state) => ({
        uiState: {
          ...state.uiState,
          showTranslation: !state.uiState.showTranslation,
        },
      }))
    },

    toggleLoop() {
      const current = get().screenData.singing.lineIndex
      if (current === null) return
      set((state) => ({
        screenData: {
          ...state.screenData,
          loopedLineIndex: state.screenData.loopedLineIndex === current ? null : current,
        },
      }))
    },

    setManualScrolling(manual: boolean) {
      set((state) => ({
        uiState: { ...state.uiState, isManualScrolling: manual },
      }))
    },
  }
})

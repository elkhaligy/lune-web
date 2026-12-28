import { create } from 'zustand'
import { nowMs, startTimeout } from '@/devices/clockDevice'
import { downloadTextFile } from '@/devices/downloadDevice'
import type { ActiveWordLookup, SavedWord, WordAnchor } from '@/models/word'
import {
  findPlayback,
  pauseLivePlayback,
  resumeLivePlayback,
  watchTrack,
} from '@/repositories/playbackRepository'
import {
  findSavedWords,
  saveSavedWords,
  watchSavedWords,
} from '@/repositories/savedWordsRepository'
import {
  cleanWord,
  formatWordsExport,
  lookUpFrenchWord,
  removeWordFromList,
  toggleWordInList,
} from '@/services/wordService'

export type WordsStatus = 'closed' | 'wallOpen'

interface WordsState {
  screenData: {
    savedWords: SavedWord[]
    activeLookup: ActiveWordLookup | null
  }
  uiState: {
    status: WordsStatus
    exportNotice: string | null
  }
  open: () => void
  close: () => void
  lookUpWord: (token: string, line: string, anchor: WordAnchor, pausesSong: boolean) => Promise<void>
  closeLookup: () => void
  toggleSaveActiveWord: () => void
  forgetWord: (word: string) => void
  openWall: () => void
  closeWall: () => void
  exportWords: () => void
}

let stopWordsWatch: (() => void) | null = null
let stopTrackWatch: (() => void) | null = null
let stopExportTimer: (() => void) | null = null
let lookupRequestId = 0

export const wordsBloc = create<WordsState>((set, get) => ({
  screenData: {
    savedWords: [],
    activeLookup: null,
  },
  uiState: {
    status: 'closed',
    exportNotice: null,
  },

  open() {
    stopWordsWatch?.()
    stopTrackWatch?.()
    const words = findSavedWords()
    set((state) => ({
      screenData: { ...state.screenData, savedWords: words },
    }))
    stopWordsWatch = watchSavedWords((nextWords) => {
      set((state) => ({
        screenData: { ...state.screenData, savedWords: nextWords },
      }))
    })
    // Close any open lookup card when another song starts.
    stopTrackWatch = watchTrack(() => {
      lookupRequestId++
      set((state) =>
        state.screenData.activeLookup
          ? { screenData: { ...state.screenData, activeLookup: null } }
          : state,
      )
    })
  },

  close() {
    stopWordsWatch?.()
    stopTrackWatch?.()
    stopExportTimer?.()
    stopWordsWatch = null
    stopTrackWatch = null
    stopExportTimer = null
  },

  async lookUpWord(token, line, anchor, pausesSong) {
    const word = cleanWord(token)
    if (!word) return
    const requestId = ++lookupRequestId

    const live = findPlayback()
    const alreadyPausedForLookup = get().screenData.activeLookup?.pausedSong ?? false
    const shouldPauseNow = !alreadyPausedForLookup && pausesSong && live.isPlaying
    const pausedSong = alreadyPausedForLookup || shouldPauseNow
    const track = live.track
    const song = track ? `${track.title} — ${track.artist}` : ''

    const saved = get().screenData.savedWords.find((entry) => entry.word === word)

    // Open the word card & pause optimistically on frame 0 (never wait for Spotify HTTP).
    if (shouldPauseNow) {
      void pauseLivePlayback(nowMs())
    }

    set((state) => ({
      screenData: {
        ...state.screenData,
        activeLookup: {
          word,
          line,
          song,
          anchor,
          pausedSong,
          meaning: saved?.meaning ?? null,
          error: null,
          isLoading: !saved,
        },
      },
    }))

    if (saved) return

    const result = await lookUpFrenchWord(word)
    if (requestId !== lookupRequestId) return

    set((state) => {
      const current = state.screenData.activeLookup
      if (!current) return state
      return {
        screenData: {
          ...state.screenData,
          activeLookup: result.ok
            ? { ...current, meaning: result.data, error: null, isLoading: false }
            : { ...current, meaning: null, error: result.failure.message, isLoading: false },
        },
      }
    })
  },

  closeLookup() {
    const pausedSong = get().screenData.activeLookup?.pausedSong ?? false
    lookupRequestId++
    set((state) => ({
      screenData: { ...state.screenData, activeLookup: null },
    }))
    if (pausedSong) {
      void resumeLivePlayback(nowMs())
    }
  },

  toggleSaveActiveWord() {
    const { activeLookup, savedWords } = get().screenData
    if (!activeLookup || !activeLookup.meaning) return
    const next = toggleWordInList(savedWords, {
      word: activeLookup.word,
      meaning: activeLookup.meaning,
      line: activeLookup.line,
      song: activeLookup.song,
    })
    saveSavedWords(next)
  },

  forgetWord(word: string) {
    const next = removeWordFromList(get().screenData.savedWords, word)
    saveSavedWords(next)
  },

  openWall() {
    const pausedSong = get().screenData.activeLookup?.pausedSong ?? false
    set((state) => ({
      screenData: { ...state.screenData, activeLookup: null },
      uiState: { ...state.uiState, status: 'wallOpen' },
    }))
    if (pausedSong) {
      void resumeLivePlayback(nowMs())
    }
  },

  closeWall() {
    set((state) => ({
      uiState: { ...state.uiState, status: 'closed' },
    }))
  },

  exportWords() {
    const { savedWords } = get().screenData
    if (savedWords.length === 0) return
    downloadTextFile('lune-words.txt', formatWordsExport(savedWords))
    stopExportTimer?.()
    set((state) => ({
      uiState: { ...state.uiState, exportNotice: 'Downloaded lune-words.txt' },
    }))
    stopExportTimer = startTimeout(2600, () => {
      set((state) => ({
        uiState: { ...state.uiState, exportNotice: null },
      }))
    })
  },
}))

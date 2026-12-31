import { create } from 'zustand'
import { nowMs, startTimeout } from '@/devices/clockDevice'
import { downloadTextFile } from '@/devices/downloadDevice'
import type {
  ActiveWordLookup,
  SavedWord,
  SongWordGroup,
  WordAnchor,
  WordOccurrence,
} from '@/models/word'
import { findTargetLanguage } from '@/repositories/authRepository'
import {
  findPlayback,
  jumpToSongMoment,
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
  countDistinctSongs,
  formatWordsExport,
  groupWordsBySong,
  canExplainInContext,
  hasOccurrenceForContext,
  lookUpContextMeaning,
  lookUpQuickMeaning,
  removeWordFromList,
  toggleWordInList,
} from '@/services/wordService'

export type WordsStatus = 'closed' | 'wallOpen'
export type WordsViewMode = 'all' | 'bySong'

interface WordsState {
  screenData: {
    savedWords: SavedWord[]
    songGroups: SongWordGroup[]
    activeLookup: ActiveWordLookup | null
    isLookupSavedInContext: boolean
    lookupSeenInSongsCount: number
  }
  uiState: {
    status: WordsStatus
    viewMode: WordsViewMode
    searchQuery: string
    jumpingKey: string | null
    jumpError: string | null
    exportNotice: string | null
  }
  open: () => void
  close: () => void
  lookUpWord: (
    token: string,
    line: string,
    lineStartSeconds: number | null,
    anchor: WordAnchor,
    pausesSong: boolean,
    songLanguage?: string,
    prevLine?: string,
    nextLine?: string,
  ) => Promise<void>
  closeLookup: () => void
  toggleSaveActiveWord: () => void
  forgetWord: (word: string) => void
  jumpToOccurrence: (occurrence: WordOccurrence, key: string) => Promise<void>
  setSearchQuery: (query: string) => void
  setViewMode: (mode: WordsViewMode) => void
  openWall: () => void
  closeWall: () => void
  exportWords: () => void
}

let stopWordsWatch: (() => void) | null = null
let stopTrackWatch: (() => void) | null = null
let stopExportTimer: (() => void) | null = null
let lookupRequestId = 0

function lookupContextMeta(words: SavedWord[], lookup: ActiveWordLookup | null) {
  if (!lookup) {
    return { isLookupSavedInContext: false, lookupSeenInSongsCount: 0 }
  }
  const existing = words.find((entry) => entry.word === lookup.word)
  return {
    isLookupSavedInContext: hasOccurrenceForContext(existing, lookup.occurrence),
    lookupSeenInSongsCount: existing ? countDistinctSongs(existing) : 0,
  }
}

export const wordsBloc = create<WordsState>((set, get) => ({
  screenData: {
    savedWords: [],
    songGroups: [],
    activeLookup: null,
    isLookupSavedInContext: false,
    lookupSeenInSongsCount: 0,
  },
  uiState: {
    status: 'closed',
    viewMode: 'all',
    searchQuery: '',
    jumpingKey: null,
    jumpError: null,
    exportNotice: null,
  },

  open() {
    stopWordsWatch?.()
    stopTrackWatch?.()
    const words = findSavedWords()
    set((state) => ({
      screenData: {
        ...state.screenData,
        savedWords: words,
        songGroups: groupWordsBySong(words),
        ...lookupContextMeta(words, state.screenData.activeLookup),
      },
    }))
    stopWordsWatch = watchSavedWords((nextWords) => {
      set((state) => ({
        screenData: {
          ...state.screenData,
          savedWords: nextWords,
          songGroups: groupWordsBySong(nextWords),
          ...lookupContextMeta(nextWords, state.screenData.activeLookup),
        },
      }))
    })
    // Close any open lookup card when another song starts.
    stopTrackWatch = watchTrack(() => {
      lookupRequestId++
      set((state) =>
        state.screenData.activeLookup
          ? {
              screenData: {
                ...state.screenData,
                activeLookup: null,
                isLookupSavedInContext: false,
                lookupSeenInSongsCount: 0,
              },
            }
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

  async lookUpWord(
    token,
    line,
    lineStartSeconds,
    anchor,
    pausesSong,
    songLanguage = '',
    prevLine = '',
    nextLine = '',
  ) {
    const word = cleanWord(token)
    if (!word) return
    // Asking again for the word already on the card keeps it as it is.
    const open = get().screenData.activeLookup
    if (open && open.word === word && open.occurrence.line === line && !open.error) return
    const requestId = ++lookupRequestId
    const now = nowMs()

    const live = findPlayback()
    const alreadyPausedForLookup = get().screenData.activeLookup?.pausedSong ?? false
    const shouldPauseNow = !alreadyPausedForLookup && pausesSong && live.isPlaying
    const pausedSong = alreadyPausedForLookup || shouldPauseNow
    const track = live.track

    const occurrence: WordOccurrence = {
      line,
      song: track?.title ?? '',
      artist: track?.artist ?? '',
      trackId: track?.id ?? '',
      trackUri:
        live.mode === 'spotify' && track?.id ? `spotify:track:${track.id}` : '',
      coverUrl: track?.coverUrl ?? '',
      lineStartSeconds: lineStartSeconds ?? (live.positionSeconds > 0 ? live.positionSeconds : null),
      savedAtMs: now,
    }

    const saved = get().screenData.savedWords.find((entry) => entry.word === word)

    // Open the word card & pause optimistically on frame 0 (never wait for Spotify HTTP).
    if (shouldPauseNow) {
      void pauseLivePlayback(now)
    }

    const context = { line, prevLine, nextLine }
    const hasContextMeaning = !saved && canExplainInContext(context)

    const activeLookup: ActiveWordLookup = {
      word,
      occurrence,
      anchor,
      pausedSong,
      quickMeaning: null,
      hasContextMeaning,
      meaning: saved?.meaning ?? null,
      error: null,
      isLoading: !saved,
    }

    set((state) => ({
      screenData: {
        ...state.screenData,
        activeLookup,
        ...lookupContextMeta(state.screenData.savedWords, activeLookup),
      },
    }))

    if (saved) return

    // Both answers are asked for at once; each shows as soon as it arrives.
    const update = (change: (current: ActiveWordLookup) => Partial<ActiveWordLookup>) => {
      const current = get().screenData.activeLookup
      if (requestId !== lookupRequestId || !current) return
      set((state) => ({
        screenData: {
          ...state.screenData,
          activeLookup: { ...current, ...change(current) },
        },
      }))
    }
    const targetLanguage = findTargetLanguage()

    const askQuick = async () => {
      const result = await lookUpQuickMeaning(word, songLanguage, targetLanguage)
      update((current) => {
        if (result.ok) return { quickMeaning: result.data.meaning, error: null }
        // Only a failure of every answer asked for is worth an error.
        if (current.hasContextMeaning) return {}
        return { error: result.failure.message, isLoading: false }
      })
      if (!hasContextMeaning && result.ok) update(() => ({ isLoading: false }))
    }

    const askContext = async () => {
      const result = await lookUpContextMeaning(word, songLanguage, context, targetLanguage)
      update((current) =>
        result.ok
          ? { ...result.data, error: null, isLoading: false }
          : {
              hasContextMeaning: false,
              error: current.quickMeaning ? null : result.failure.message,
              isLoading: false,
            },
      )
    }

    await Promise.all([askQuick(), hasContextMeaning ? askContext() : undefined])
  },

  closeLookup() {
    const pausedSong = get().screenData.activeLookup?.pausedSong ?? false
    lookupRequestId++
    set((state) => ({
      screenData: {
        ...state.screenData,
        activeLookup: null,
        isLookupSavedInContext: false,
        lookupSeenInSongsCount: 0,
      },
    }))
    if (pausedSong) {
      void resumeLivePlayback(nowMs())
    }
  },

  toggleSaveActiveWord() {
    const { activeLookup, savedWords } = get().screenData
    const meaning = activeLookup?.meaning ?? activeLookup?.quickMeaning
    if (!activeLookup || !meaning) return
    const next = toggleWordInList(savedWords, {
      word: activeLookup.word,
      meaning,
      occurrence: activeLookup.occurrence,
    })
    saveSavedWords(next)
  },

  forgetWord(word: string) {
    const next = removeWordFromList(get().screenData.savedWords, word)
    saveSavedWords(next)
  },

  async jumpToOccurrence(occurrence: WordOccurrence, key: string) {
    set((state) => ({
      uiState: { ...state.uiState, jumpingKey: key, jumpError: null },
    }))

    const result = await jumpToSongMoment(occurrence, nowMs())
    if (!result.ok) {
      set((state) => ({
        uiState: {
          ...state.uiState,
          jumpingKey: null,
          jumpError: result.failure.message,
        },
      }))
      return
    }

    set((state) => ({
      uiState: {
        ...state.uiState,
        jumpingKey: null,
        jumpError: null,
        status: 'closed',
      },
    }))
  },

  setSearchQuery(query: string) {
    set((state) => ({
      uiState: { ...state.uiState, searchQuery: query },
    }))
  },

  setViewMode(mode: WordsViewMode) {
    set((state) => ({
      uiState: { ...state.uiState, viewMode: mode, jumpError: null },
    }))
  },

  openWall() {
    const pausedSong = get().screenData.activeLookup?.pausedSong ?? false
    set((state) => ({
      screenData: { ...state.screenData, activeLookup: null },
      uiState: { ...state.uiState, status: 'wallOpen', jumpError: null },
    }))
    if (pausedSong) {
      void resumeLivePlayback(nowMs())
    }
  },

  closeWall() {
    set((state) => ({
      uiState: { ...state.uiState, status: 'closed', jumpError: null },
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

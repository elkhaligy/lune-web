import type { SavedWord, WordOccurrence } from '@/models/word'
import { readLocalJson, writeLocalJson } from '@/storage/browserStorage'

const SAVED_WORDS_KEY = 'lune:saved-words:v1'

type WordsListener = (words: SavedWord[]) => void
const listeners = new Set<WordsListener>()

interface LegacySavedWord {
  word?: unknown
  meaning?: unknown
  line?: unknown
  song?: unknown
  occurrences?: unknown
}

function normalizeOccurrence(raw: unknown): WordOccurrence | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const line = typeof item.line === 'string' ? item.line : ''
  const song = typeof item.song === 'string' ? item.song : ''
  const artist = typeof item.artist === 'string' ? item.artist : ''
  const trackId = typeof item.trackId === 'string' ? item.trackId : ''
  const trackUri =
    typeof item.trackUri === 'string'
      ? item.trackUri
      : trackId && trackId !== 'demo-clair-de-nuit'
        ? `spotify:track:${trackId}`
        : ''
  const coverUrl = typeof item.coverUrl === 'string' ? item.coverUrl : ''
  const lineStartSeconds =
    typeof item.lineStartSeconds === 'number' && Number.isFinite(item.lineStartSeconds)
      ? item.lineStartSeconds
      : null
  const savedAtMs =
    typeof item.savedAtMs === 'number' && Number.isFinite(item.savedAtMs) ? item.savedAtMs : 0

  return {
    line,
    song,
    artist,
    trackId,
    trackUri,
    coverUrl,
    lineStartSeconds,
    savedAtMs,
  }
}

/**
 * Migrates any v1 `{ word, meaning, line, song }` browser entries seamlessly
 * into the deduplicated `{ word, meaning, occurrences[] }` format.
 */
function normalizeSavedWord(raw: unknown): SavedWord | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as LegacySavedWord
  if (typeof item.word !== 'string' || typeof item.meaning !== 'string') return null

  if (Array.isArray(item.occurrences)) {
    const occurrences = item.occurrences
      .map(normalizeOccurrence)
      .filter((entry): entry is WordOccurrence => entry !== null)
    return { word: item.word, meaning: item.meaning, occurrences }
  }

  const legacyLine = typeof item.line === 'string' ? item.line : ''
  const legacySongRaw = typeof item.song === 'string' ? item.song : ''
  const [songTitle, songArtist] = legacySongRaw.split(' — ')
  const occurrences: WordOccurrence[] =
    legacyLine || legacySongRaw
      ? [
          {
            line: legacyLine,
            song: songTitle ?? legacySongRaw,
            artist: songArtist ?? '',
            trackId: '',
            trackUri: '',
            coverUrl: '',
            lineStartSeconds: null,
            savedAtMs: 0,
          },
        ]
      : []

  return { word: item.word, meaning: item.meaning, occurrences }
}

export function findSavedWords(): SavedWord[] {
  const stored = readLocalJson<unknown>(SAVED_WORDS_KEY)
  if (!Array.isArray(stored)) return []
  return stored
    .map(normalizeSavedWord)
    .filter((entry): entry is SavedWord => entry !== null)
}

export function saveSavedWords(words: SavedWord[]): void {
  writeLocalJson(SAVED_WORDS_KEY, words)
  for (const listener of listeners) {
    listener(words)
  }
}

export function watchSavedWords(listener: WordsListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

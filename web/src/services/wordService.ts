import type { Result } from '@/models/result'
import { inferWordSourceLanguage } from '@/models/textScript'
import {
  cleanWord,
  type SavedWord,
  type SongWordGroup,
  type WordMeaning,
  type WordOccurrence,
} from '@/models/word'
import {
  hasTranslationBackend,
  lookupWordWithBackend,
  translateText,
} from '@/repositories/translationRepository'

const MEANING_LANGUAGE = 'en'

export { cleanWord }

export interface WordLookupContext {
  readonly line?: string
  readonly prevLine?: string
  readonly nextLine?: string
}

function targetOrDefault(targetLanguage: string): string {
  return targetLanguage.trim().toLowerCase() || MEANING_LANGUAGE
}

/** Whether a meaning that fits the lyric line can be asked for. */
export function canExplainInContext(context?: WordLookupContext, useAi = true): boolean {
  return useAi && Boolean(context?.line?.trim()) && hasTranslationBackend()
}

/** Plain translation of the word on its own: fast, but blind to idioms. */
export async function lookUpQuickMeaning(
  word: string,
  songLanguage = '',
  targetLanguage = MEANING_LANGUAGE,
): Promise<Result<WordMeaning>> {
  const sourceLanguage = inferWordSourceLanguage(word, songLanguage)
  const result = await translateText(word, targetOrDefault(targetLanguage), sourceLanguage)
  if (!result.ok) return result
  return { ok: true, data: { meaning: result.data.text.trim() } }
}

/** The AI's meaning of the word in this lyric line. */
export async function lookUpContextMeaning(
  word: string,
  songLanguage: string,
  context: WordLookupContext,
  targetLanguage = MEANING_LANGUAGE,
): Promise<Result<WordMeaning>> {
  const result = await lookupWordWithBackend({
    word,
    line: context.line?.trim() ?? '',
    prevLine: context.prevLine?.trim() || undefined,
    nextLine: context.nextLine?.trim() || undefined,
    songLanguage: songLanguage || undefined,
    targetLanguage: targetOrDefault(targetLanguage),
  })
  if (!result.ok) return result
  const { meaning, lemma, partOfSpeech, note } = result.data
  return {
    ok: true,
    data: {
      meaning,
      ...(lemma ? { lemma } : {}),
      ...(partOfSpeech ? { partOfSpeech } : {}),
      ...(note ? { note } : {}),
    },
  }
}

function occurrenceKey(occurrence: WordOccurrence): string {
  const songPart = occurrence.trackId || `${occurrence.song}::${occurrence.artist}`.toLowerCase()
  return `${songPart}::${occurrence.line.trim().toLowerCase()}`
}

function songGroupKey(occurrence: WordOccurrence): string {
  return occurrence.trackId || `${occurrence.song}::${occurrence.artist}`.toLowerCase() || 'unknown'
}

export function hasOccurrenceForContext(
  entry: SavedWord | undefined,
  candidate: WordOccurrence,
): boolean {
  if (!entry) return false
  const targetKey = occurrenceKey(candidate)
  return entry.occurrences.some((item) => occurrenceKey(item) === targetKey)
}

export function countDistinctSongs(entry: SavedWord): number {
  const keys = new Set(
    entry.occurrences
      .filter((item) => item.song || item.trackId)
      .map((item) => songGroupKey(item)),
  )
  return keys.size
}

/**
 * Deduplicated save/toggle with multi-song context:
 * - New word → appends a new `SavedWord` with this song occurrence.
 * - Existing word + NEW song/line → adds this occurrence onto the existing entry.
 * - Existing word + SAME song/line → removes this occurrence (and deletes the
 *   word if that was its last occurrence).
 */
export function toggleWordInList(
  words: SavedWord[],
  candidate: { word: string; meaning: string; occurrence: WordOccurrence },
): SavedWord[] {
  const existingIndex = words.findIndex((item) => item.word === candidate.word)
  if (existingIndex < 0) {
    return [
      ...words,
      {
        word: candidate.word,
        meaning: candidate.meaning,
        occurrences: [candidate.occurrence],
      },
    ]
  }

  const existing = words[existingIndex]
  const targetKey = occurrenceKey(candidate.occurrence)
  const hasSameContext = existing.occurrences.some((item) => occurrenceKey(item) === targetKey)

  if (hasSameContext) {
    const remaining = existing.occurrences.filter((item) => occurrenceKey(item) !== targetKey)
    if (remaining.length === 0) {
      return words.filter((item) => item.word !== candidate.word)
    }
    return words.map((item, idx) =>
      idx === existingIndex ? { ...item, occurrences: remaining } : item,
    )
  }

  // Word already saved in another song/line: merge this new song context onto it.
  const updated: SavedWord = {
    ...existing,
    meaning: existing.meaning || candidate.meaning,
    occurrences: [candidate.occurrence, ...existing.occurrences],
  }
  return [...words.filter((_, idx) => idx !== existingIndex), updated]
}

export function removeWordFromList(words: SavedWord[], word: string): SavedWord[] {
  return words.filter((item) => item.word !== word)
}

export function groupWordsBySong(words: SavedWord[]): SongWordGroup[] {
  const map = new Map<
    string,
    {
      key: string
      song: string
      artist: string
      coverUrl: string
      trackId: string
      trackUri: string
      latestSavedAtMs: number
      items: Array<{ word: string; meaning: string; occurrence: WordOccurrence }>
    }
  >()

  for (const entry of [...words].reverse()) {
    for (const occurrence of entry.occurrences) {
      const key = songGroupKey(occurrence)
      const existing = map.get(key)
      if (existing) {
        if (!existing.coverUrl && occurrence.coverUrl) existing.coverUrl = occurrence.coverUrl
        if (!existing.trackUri && occurrence.trackUri) existing.trackUri = occurrence.trackUri
        if (occurrence.savedAtMs > existing.latestSavedAtMs) {
          existing.latestSavedAtMs = occurrence.savedAtMs
        }
        existing.items.push({ word: entry.word, meaning: entry.meaning, occurrence })
      } else {
        map.set(key, {
          key,
          song: occurrence.song || 'Unknown song',
          artist: occurrence.artist,
          coverUrl: occurrence.coverUrl,
          trackId: occurrence.trackId,
          trackUri: occurrence.trackUri,
          latestSavedAtMs: occurrence.savedAtMs,
          items: [{ word: entry.word, meaning: entry.meaning, occurrence }],
        })
      }
    }
  }

  return [...map.values()]
    .sort((a, b) => b.latestSavedAtMs - a.latestSavedAtMs)
    .map(({ latestSavedAtMs: _, ...group }) => group)
}

function formatTimestamp(seconds: number | null): string {
  if (seconds === null || seconds < 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return ` (${mins}:${secs.toString().padStart(2, '0')})`
}

export function formatWordsExport(words: SavedWord[]): string {
  return words
    .map((entry) => {
      const lines = [`${entry.word} - ${entry.meaning}`]
      for (const occ of entry.occurrences) {
        if (occ.line) lines.push(`    "${occ.line}"`)
        if (occ.song) {
          const songLabel = occ.artist ? `${occ.song} — ${occ.artist}` : occ.song
          lines.push(`    ${songLabel}${formatTimestamp(occ.lineStartSeconds)}`)
        }
      }
      lines.push('')
      return lines.join('\n')
    })
    .join('\n')
}

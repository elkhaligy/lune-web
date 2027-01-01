import type { Lyrics } from '@/models/lyrics'
import { err, ok, type Result } from '@/models/result'
import { containsNonLatinLetters } from '@/models/textScript'
import type { Track } from '@/models/track'
import {
  findExactLrclibRecord,
  searchLrclibRecords,
} from '@/repositories/lyricsRepository'
import {
  hasTranslationBackend,
  translateSongWithBackend,
  translateText,
} from '@/repositories/translationRepository'
import {
  candidateFromLrclib,
  chooseBestLyrics,
  removeVersionFromTitle,
  usableLyrics,
} from '@/services/lyricsMatchingService'
import { comparableText } from '@/services/textComparisonService'

const TARGET_LANGUAGE = 'en'
const MAX_BATCH_CHARACTERS = 1500
const LETTER_REGEX = /\p{L}/u

export async function findBestLyrics(track: Track): Promise<Result<Lyrics>> {
  const exactResult = await findExactLrclibRecord({
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationSeconds: Math.round(track.durationSeconds),
  })
  if (!exactResult.ok) return exactResult

  const exact = exactResult.data
    ? usableLyrics(candidateFromLrclib(exactResult.data), track)
    : null
  if (exact && exact.isTimed) return ok(exact)

  const searchResult = await searchLrclibRecords({
    title: removeVersionFromTitle(track.title),
    artist: track.artist,
  })
  if (!searchResult.ok) {
    return exact ? ok(exact) : searchResult
  }

  const searched = chooseBestLyrics(searchResult.data.map(candidateFromLrclib), track)
  if (searched && searched.isTimed) return ok(searched)

  const chosen = exact ?? searched
  if (!chosen) return err('notFound', 'No lyrics found for this song.')
  return ok(chosen)
}

export async function translateLyricsLines(
  lyrics: Lyrics,
  track?: Pick<Track, 'title' | 'artist'>,
  targetLanguage = TARGET_LANGUAGE,
  useAi = true,
): Promise<Result<Lyrics>> {
  const texts = lyrics.lines.map((line) => line.text)
  const normalizedTarget = targetLanguage.trim().toLowerCase() || TARGET_LANGUAGE

  // Prefer context-aware backend translation when configured; seamlessly fall back to Google gtx.
  if (useAi && hasTranslationBackend()) {
    const backendResult = await translateSongWithBackend({
      title: track?.title ?? '',
      artist: track?.artist ?? '',
      lines: texts,
      targetLanguage: normalizedTarget,
    })
    if (backendResult.ok) {
      const { translations, sourceLanguage, dialect } = backendResult.data
      return ok({
        isTimed: lyrics.isTimed,
        isTranslated: true,
        language: sourceLanguage,
        ...(dialect ? { dialect } : {}),
        translationSource: 'ai',
        lines: lyrics.lines.map((line, index) => ({
          ...line,
          translation: translations[index] ?? '',
        })),
      })
    }
  }

  const translatedResult = await translateInBatches(texts, normalizedTarget)
  if (!translatedResult.ok) return translatedResult

  const { translations, sourceLanguage } = translatedResult.data
  return ok({
    isTimed: lyrics.isTimed,
    isTranslated: true,
    language: sourceLanguage,
    translationSource: 'google',
    lines: lyrics.lines.map((line, index) => ({
      ...line,
      translation: translations[index] ?? '',
    })),
  })
}

async function translateInBatches(
  texts: string[],
  targetLanguage: string,
): Promise<Result<{ translations: string[]; sourceLanguage: string }>> {
  const translations = Array<string>(texts.length).fill('')
  const languageWeights = new Map<string, number>()
  const targetLanguageBatches: number[][] = []

  const recordLanguage = (language: string, lineCount: number) => {
    const normalized = language.trim().toLowerCase()
    if (!normalized || normalized === 'auto' || normalized === targetLanguage) return
    languageWeights.set(normalized, (languageWeights.get(normalized) ?? 0) + lineCount)
  }

  const store = (indices: number[], lines: string[]) => {
    for (let i = 0; i < indices.length; i++) {
      const original = texts[indices[i]]
      const candidate = lines[i] ?? ''
      if (candidate && comparableText(candidate) !== comparableText(original)) {
        translations[indices[i]] = candidate
      }
    }
  }

  for (const indices of splitIntoBatches(texts)) {
    const batch = indices.map((index) => texts[index])
    const batchResult = await translateBatch(batch, targetLanguage, 'auto')
    if (!batchResult.ok) return batchResult

    if (batchResult.data.sourceLanguage === targetLanguage) {
      // A mostly-English batch can still hold Arabic or Russian lines: send
      // those on their own so auto-detection sees their script.
      const nonLatinIndices = indices.filter((index) => containsNonLatinLetters(texts[index]))
      if (nonLatinIndices.length > 0) {
        const rescued = await translateBatch(
          nonLatinIndices.map((index) => texts[index]),
          targetLanguage,
          'auto',
        )
        if (!rescued.ok) return rescued
        recordLanguage(rescued.data.sourceLanguage, nonLatinIndices.length)
        store(nonLatinIndices, rescued.data.lines)
      }
      if (nonLatinIndices.length < indices.length) {
        targetLanguageBatches.push(indices)
      }
      continue
    }

    recordLanguage(batchResult.data.sourceLanguage, indices.length)
    store(indices, batchResult.data.lines)
  }

  const dominantLanguage = pickDominantLanguage(languageWeights)

  // If another batch revealed a foreign song language (e.g. French chorus after
  // an English+French verse), retry target-language batches with that hint.
  if (dominantLanguage) {
    for (const indices of targetLanguageBatches) {
      const remaining = indices.filter((index) => !translations[index])
      if (remaining.length === 0) continue
      const retried = await translateBatch(
        remaining.map((index) => texts[index]),
        targetLanguage,
        dominantLanguage,
      )
      if (!retried.ok) return retried
      store(remaining, retried.data.lines)
    }
  }

  return ok({ translations, sourceLanguage: dominantLanguage })
}

async function translateBatch(
  texts: string[],
  targetLanguage: string,
  sourceLanguage: string,
): Promise<Result<{ lines: string[]; sourceLanguage: string }>> {
  const translatedResult = await translateText(
    texts.join('\n'),
    targetLanguage,
    sourceLanguage,
  )
  if (!translatedResult.ok) return translatedResult

  const detected = translatedResult.data.sourceLanguage.trim().toLowerCase()
  if (sourceLanguage === 'auto' && detected === targetLanguage) {
    return ok({ lines: Array<string>(texts.length).fill(''), sourceLanguage: detected })
  }

  const lines = translatedResult.data.text
    .replaceAll('\r\n', '\n')
    .trim()
    .split('\n')
    .map((line) => line.trim())
  if (lines.length === texts.length) return ok({ lines, sourceLanguage: detected })
  if (texts.length === 1) {
    return ok({ lines: [lines.filter(Boolean).join(' ')], sourceLanguage: detected })
  }

  const middle = Math.floor(texts.length / 2)
  const firstHalf = await translateBatch(
    texts.slice(0, middle),
    targetLanguage,
    sourceLanguage,
  )
  if (!firstHalf.ok) return firstHalf
  const secondHalf = await translateBatch(
    texts.slice(middle),
    targetLanguage,
    sourceLanguage,
  )
  if (!secondHalf.ok) return secondHalf

  const pickedLanguage =
    firstHalf.data.sourceLanguage && firstHalf.data.sourceLanguage !== targetLanguage
      ? firstHalf.data.sourceLanguage
      : secondHalf.data.sourceLanguage

  return ok({
    lines: [...firstHalf.data.lines, ...secondHalf.data.lines],
    sourceLanguage: pickedLanguage,
  })
}

function pickDominantLanguage(weights: Map<string, number>): string {
  let best = ''
  let bestWeight = 0
  for (const [language, weight] of weights.entries()) {
    if (weight > bestWeight) {
      best = language
      bestWeight = weight
    }
  }
  return best
}

function splitIntoBatches(texts: string[]): number[][] {
  const batches: number[][] = []
  let current: number[] = []
  let characters = 0

  for (let index = 0; index < texts.length; index++) {
    const text = texts[index]
    if (!LETTER_REGEX.test(text)) continue
    if (current.length > 0 && characters + text.length > MAX_BATCH_CHARACTERS) {
      batches.push(current)
      current = []
      characters = 0
    }
    current.push(index)
    characters += text.length + 1
  }
  if (current.length > 0) batches.push(current)
  return batches
}

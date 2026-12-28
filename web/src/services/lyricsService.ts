import type { Lyrics } from '@/models/lyrics'
import { err, ok, type Result } from '@/models/result'
import type { Track } from '@/models/track'
import {
  findExactLrclibRecord,
  searchLrclibRecords,
} from '@/repositories/lyricsRepository'
import { translateText } from '@/repositories/translationRepository'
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

export async function translateLyricsLines(lyrics: Lyrics): Promise<Result<Lyrics>> {
  const texts = lyrics.lines.map((line) => line.text)
  const translatedResult = await translateInBatches(texts, TARGET_LANGUAGE)
  if (!translatedResult.ok) return translatedResult

  const translations = translatedResult.data
  return ok({
    isTimed: lyrics.isTimed,
    isTranslated: true,
    lines: lyrics.lines.map((line, index) => ({
      ...line,
      translation: translations[index] ?? '',
    })),
  })
}

async function translateInBatches(
  texts: string[],
  targetLanguage: string,
): Promise<Result<string[]>> {
  const translations = Array<string>(texts.length).fill('')

  for (const indices of splitIntoBatches(texts)) {
    const batch = indices.map((index) => texts[index])
    const batchResult = await translateBatch(batch, targetLanguage)
    if (!batchResult.ok) return batchResult

    for (let i = 0; i < indices.length; i++) {
      const original = texts[indices[i]]
      const translated = batchResult.data[i] ?? ''
      if (comparableText(translated) !== comparableText(original)) {
        translations[indices[i]] = translated
      }
    }
  }
  return ok(translations)
}

async function translateBatch(
  texts: string[],
  targetLanguage: string,
): Promise<Result<string[]>> {
  const translatedResult = await translateText(texts.join('\n'), targetLanguage)
  if (!translatedResult.ok) return translatedResult

  if (translatedResult.data.sourceLanguage === targetLanguage) {
    return ok(Array<string>(texts.length).fill(''))
  }

  const lines = translatedResult.data.text.split('\n').map((line) => line.trim())
  if (lines.length === texts.length) return ok(lines)
  if (texts.length === 1) return ok([lines.join(' ')])

  const middle = Math.floor(texts.length / 2)
  const firstHalf = await translateBatch(texts.slice(0, middle), targetLanguage)
  if (!firstHalf.ok) return firstHalf
  const secondHalf = await translateBatch(texts.slice(middle), targetLanguage)
  if (!secondHalf.ok) return secondHalf

  return ok([...firstHalf.data, ...secondHalf.data])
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

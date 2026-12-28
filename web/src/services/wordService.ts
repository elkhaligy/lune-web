import type { Result } from '@/models/result'
import { cleanWord, type SavedWord } from '@/models/word'
import { translateText } from '@/repositories/translationRepository'

const WORD_LANGUAGE = 'fr'
const MEANING_LANGUAGE = 'en'

export { cleanWord }

export async function lookUpFrenchWord(word: string): Promise<Result<string>> {
  const result = await translateText(word, MEANING_LANGUAGE, WORD_LANGUAGE)
  if (!result.ok) return result
  return { ok: true, data: result.data.text.trim() }
}

export function toggleWordInList(words: SavedWord[], candidate: SavedWord): SavedWord[] {
  const exists = words.some((item) => item.word === candidate.word)
  if (exists) {
    return words.filter((item) => item.word !== candidate.word)
  }
  return [...words, candidate]
}

export function removeWordFromList(words: SavedWord[], word: string): SavedWord[] {
  return words.filter((item) => item.word !== word)
}

export function formatWordsExport(words: SavedWord[]): string {
  return words
    .map((entry) =>
      [
        `${entry.word} - ${entry.meaning}`,
        entry.line ? `    ${entry.line}` : null,
        entry.song ? `    ${entry.song}` : null,
        '',
      ]
        .filter((line): line is string => line !== null)
        .join('\n'),
    )
    .join('\n')
}

import type { SavedWord } from '@/models/word'
import { readLocalJson, writeLocalJson } from '@/storage/browserStorage'

const SAVED_WORDS_KEY = 'lune:saved-words:v1'

type WordsListener = (words: SavedWord[]) => void
const listeners = new Set<WordsListener>()

export function findSavedWords(): SavedWord[] {
  const stored = readLocalJson<unknown>(SAVED_WORDS_KEY)
  if (!Array.isArray(stored)) return []
  return stored.filter(
    (item): item is SavedWord =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as SavedWord).word === 'string' &&
      typeof (item as SavedWord).meaning === 'string',
  )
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

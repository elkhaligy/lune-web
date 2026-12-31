export interface WordOccurrence {
  readonly line: string
  readonly song: string
  readonly artist: string
  readonly trackId: string
  readonly trackUri: string
  readonly coverUrl: string
  readonly lineStartSeconds: number | null
  readonly savedAtMs: number
}

export interface SavedWord {
  readonly word: string
  readonly meaning: string
  readonly occurrences: WordOccurrence[]
}

export interface SongWordGroup {
  readonly key: string
  readonly song: string
  readonly artist: string
  readonly coverUrl: string
  readonly trackId: string
  readonly trackUri: string
  readonly items: Array<{
    readonly word: string
    readonly meaning: string
    readonly occurrence: WordOccurrence
  }>
}

export interface WordAnchor {
  readonly x: number
  readonly y: number
}

export interface WordMeaning {
  readonly meaning: string
  readonly lemma?: string
  readonly partOfSpeech?: string
  readonly note?: string
}

export interface ActiveWordLookup {
  readonly word: string
  readonly occurrence: WordOccurrence
  readonly anchor: WordAnchor
  readonly pausedSong: boolean
  /** Plain translation of the word alone; arrives first. */
  readonly quickMeaning: string | null
  /** Whether the AI's in-context meaning is asked for too. */
  readonly hasContextMeaning: boolean
  /** In-context meaning, or the saved one for a word already kept. */
  readonly meaning: string | null
  /** Why the in-context meaning could not be fetched, to show in its place. */
  readonly contextError: string | null
  readonly lemma?: string
  readonly partOfSpeech?: string
  readonly note?: string
  readonly error: string | null
  readonly isLoading: boolean
}

const ELISION = /^(?:l|d|j|m|t|s|c|n|qu)['’]/
// Preserve trailing combining marks (such as Arabic tashkeel) while stripping
// surrounding punctuation.
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{Mn}]+$/gu

/** The dictionary word in a piece of a lyric line: "L'été," becomes "été". */
export function cleanWord(token: string): string {
  return token
    .replaceAll('\u0640', '')
    .toLowerCase()
    .replace(EDGES, '')
    .replace(ELISION, '')
}

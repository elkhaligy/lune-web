export interface WordStart {
  readonly letter: number
  readonly seconds: number
  readonly endSeconds?: number
}

export interface LyricLine {
  readonly text: string
  readonly startSeconds: number | null
  readonly translation: string
  readonly wordStarts: readonly WordStart[]
  readonly endSeconds?: number
}

export interface Lyrics {
  readonly lines: readonly LyricLine[]
  readonly isTimed: boolean
  readonly isTranslated: boolean
  readonly language?: string
  readonly dialect?: string
  readonly translationSource?: 'ai' | 'google'
}

export interface SingingState {
  readonly lineIndex: number | null
  readonly sungShare: number
  readonly repeatFromSeconds: number | null
}

export interface LyricsCandidate {
  readonly title: string
  readonly artist: string
  readonly durationSeconds: number
  readonly timedLyrics: Lyrics | null
  readonly untimedLyrics: Lyrics | null
}

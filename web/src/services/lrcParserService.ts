import type { LyricLine, WordStart } from '@/models/lyrics'

const LINE_TIME_PREFIX = /^\[(\d+):(\d+(?:[.:]\d+)?)\]/
const WORD_TIME = /<(\d+):(\d+(?:\.\d+)?)>/g

/**
 * Parses LRC timed lyrics: "[01:23.45] Words" and optional "<01:23.80>" word timestamps.
 * Exact port of Lune's `lrc_parser.dart`.
 */
export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = []

  for (const rawLine of lrcText.split('\n')) {
    const startTimes: number[] = []
    let rest = rawLine

    while (true) {
      const match = LINE_TIME_PREFIX.exec(rest)
      if (!match) break
      const minutes = Number.parseInt(match[1], 10)
      const seconds = Number.parseFloat(match[2].replace(':', '.'))
      startTimes.push(minutes * 60 + seconds)
      rest = rest.slice(match[0].length)
    }

    if (startTimes.length === 0) continue

    const { text, wordStarts } = readWords(rest)
    for (const start of startTimes) {
      lines.push({
        text,
        startSeconds: start,
        translation: '',
        wordStarts: startTimes.length === 1 ? wordStarts : [],
      })
    }
  }

  return lines.sort((a, b) => (a.startSeconds ?? 0) - (b.startSeconds ?? 0))
}

function readWords(line: string): { text: string; wordStarts: WordStart[] } {
  let text = ''
  const starts: WordStart[] = []
  let from = 0
  let pending: number | null = null

  const add = (rawPiece: string) => {
    let piece = rawPiece
    if (text.length === 0 || text.endsWith(' ')) {
      piece = piece.trimStart()
    }
    if (piece.trim().length === 0) {
      text += piece
      return
    }
    if (pending !== null) {
      const indent = piece.length - piece.trimStart().length
      starts.push({ letter: text.length + indent, seconds: pending })
      pending = null
    }
    text += piece
  }

  WORD_TIME.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = WORD_TIME.exec(line)) !== null) {
    add(line.slice(from, match.index))
    pending = Number.parseInt(match[1], 10) * 60 + Number.parseFloat(match[2])
    from = match.index + match[0].length
  }
  add(line.slice(from))

  return { text: text.trimEnd(), wordStarts: starts }
}

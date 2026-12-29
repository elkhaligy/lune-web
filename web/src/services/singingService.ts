import type { LyricLine, Lyrics, SingingState } from '@/models/lyrics'
import { containsNonLatinLetters } from '@/models/textScript'

const FASTEST_SECONDS_PER_SYLLABLE = 0.15
const SLOWEST_SECONDS_PER_SYLLABLE = 0.6
const PAUSE_SYLLABLES = 0.8
const HELD_SYLLABLES = 0.5
const LONGEST_SHARE_OF_LINE = 0.95
const LEAST_SECONDS_PER_SYLLABLE = 0.12
const LEAST_LINE_SECONDS = 0.1
const SHORTEST_REST_SECONDS = 0.1
const MOST_RUSHED_SHARE = 0.25
const WORD_TIMED_SHARE = 0.7
const LOOP_SLACK_SECONDS = 1.0

const WORD_REGEX = /\S+/g
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u
const NON_LETTER = /[^\p{L}]/gu
const LATIN_VOWELS = /[aeiouyàâäáéèêëíîïóôöúùûüœæ]+/g
const CYRILLIC_VOWELS = /[аеёиоуыэюя]/g
const SYLLABIC_CHARS = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g
const SILENT_ENDING = /[^aeiouyé]es?$/
const PAUSE_ENDING = /[,;:.!?…،؛؟。、！？]$/

interface WeightedWord {
  start: number
  end: number
  syllables: number
  weight: number
}

interface VoiceCurve {
  seconds: number[]
  letters: number[]
  speeds: number[]
}

/**
 * Estimates spoken syllables for Latin (leaving out French silent "e"),
 * Cyrillic (vowel letters), CJK/Kana/Hangul (syllabic characters), and other
 * non-Latin scripts such as Arabic or Hebrew (roughly two letters per syllable).
 */
export function countSyllables(word: string): number {
  const letters = word.replaceAll('\u0640', '').toLowerCase().replace(NON_LETTER, '')
  const syllabicMatches = letters.match(SYLLABIC_CHARS)
  if (syllabicMatches && syllabicMatches.length > 0) {
    return syllabicMatches.length
  }
  const cyrillicMatches = letters.match(CYRILLIC_VOWELS)
  if (cyrillicMatches && cyrillicMatches.length > 0) {
    return cyrillicMatches.length
  }
  if (containsNonLatinLetters(letters)) {
    return Math.max(Math.floor((letters.length + 1) / 2), 1)
  }
  let count = (letters.match(LATIN_VOWELS) ?? []).length
  if (count > 1 && SILENT_ENDING.test(letters)) count--
  return Math.max(count, 1)
}

/** Median singing speed across lines so instrumental breaks don't skew it. */
export function buildSecondsPerSyllable(lyrics: Lyrics): number {
  if (!lyrics.isTimed) return SLOWEST_SECONDS_PER_SYLLABLE
  const rates: number[] = []

  for (let index = 0; index + 1 < lyrics.lines.length; index++) {
    const line = lyrics.lines[index]
    const nextStart = lyrics.lines[index + 1].startSeconds
    if (line.startSeconds === null || nextStart === null) continue
    if (!LETTER_OR_DIGIT.test(line.text)) continue
    const seconds = nextStart - line.startSeconds
    const weight = wordsOf(line.text).reduce((sum, word) => sum + word.weight, 0)
    if (weight > 0) rates.push(seconds / weight)
  }

  if (rates.length === 0) return SLOWEST_SECONDS_PER_SYLLABLE
  rates.sort((a, b) => a - b)
  const median = rates[Math.floor(rates.length / 2)]
  return Math.min(SLOWEST_SECONDS_PER_SYLLABLE, Math.max(FASTEST_SECONDS_PER_SYLLABLE, median))
}

/**
 * Whether the line has word times somebody could actually have sung.
 * Rejects bunched uploads that would race the glow through a line.
 */
export function hasUsableWordTimes(line: LyricLine): boolean {
  const starts = line.wordStarts
  if (starts.length === 0) return false
  let rushed = 0
  for (let index = 0; index + 1 < starts.length; index++) {
    const slice = line.text.slice(starts[index].letter, starts[index + 1].letter)
    const syllables = wordsOf(slice).reduce((sum, word) => sum + word.syllables, 0)
    const seconds = starts[index + 1].seconds - starts[index].seconds
    if (seconds < syllables * LEAST_SECONDS_PER_SYLLABLE) rushed++
  }
  return rushed <= (starts.length - 1) * MOST_RUSHED_SHARE
}

/** Whether the fill follows real word times rather than a syllable estimate. */
export function isWordTimed(lyrics: Lyrics): boolean {
  const sung = lyrics.lines.filter((line) => line.text.trim().length > 0)
  if (!lyrics.isTimed || sung.length === 0) return false
  const timed = sung.filter(hasUsableWordTimes)
  return timed.length >= sung.length * WORD_TIMED_SHARE
}

export function buildSinging(
  lyrics: Lyrics,
  params: {
    positionSeconds: number
    songDurationSeconds: number
    secondsPerSyllable: number
    loopedLineIndex: number | null
  },
): SingingState {
  if (!lyrics.isTimed) {
    return { lineIndex: null, sungShare: 0, repeatFromSeconds: null }
  }
  const lines = lyrics.lines
  const endOf = (index: number): number =>
    index + 1 < lines.length
      ? (lines[index + 1].startSeconds ?? params.songDurationSeconds)
      : params.songDurationSeconds

  if (params.loopedLineIndex !== null && lines[params.loopedLineIndex]) {
    const end = endOf(params.loopedLineIndex)
    if (params.positionSeconds >= end && params.positionSeconds < end + LOOP_SLACK_SECONDS) {
      return {
        lineIndex: params.loopedLineIndex,
        sungShare: 1,
        repeatFromSeconds: lines[params.loopedLineIndex].startSeconds,
      }
    }
  }

  let activeIndex = -1
  for (let index = lines.length - 1; index >= 0; index--) {
    const start = lines[index].startSeconds
    if (start !== null && start <= params.positionSeconds) {
      activeIndex = index
      break
    }
  }
  if (activeIndex < 0) {
    return { lineIndex: null, sungShare: 0, repeatFromSeconds: null }
  }

  return {
    lineIndex: activeIndex,
    sungShare: computeSungShare(lines[activeIndex], {
      positionSeconds: params.positionSeconds,
      lineEndSeconds: endOf(activeIndex),
      secondsPerSyllable: params.secondsPerSyllable,
    }),
    repeatFromSeconds: null,
  }
}

/**
 * Exact Lune singing progress algorithm (`word_timing.dart` + `voice_curve.dart`):
 * - Word-timed lines glide through word timestamps along a monotone cubic
 *   Hermite `VoiceCurve` (with minimum syllable duration clamping & rests).
 * - Line-timed lines pace word-by-word using French syllable counts, breath
 *   pauses at punctuation, and a slightly held final word.
 */
export function computeSungShare(
  line: LyricLine,
  params: {
    positionSeconds: number
    lineEndSeconds: number
    secondsPerSyllable: number
  },
): number {
  const words = wordsOf(line.text)
  if (words.length === 0 || line.startSeconds === null) return 1
  const length = line.text.length
  if (length === 0) return 1

  if (hasUsableWordTimes(line)) {
    if (params.positionSeconds < line.wordStarts[0].seconds) return 0
    const curve = buildVoiceCurve(line, params.lineEndSeconds, params.secondsPerSyllable)
    return Math.min(1, Math.max(0, evaluateVoiceCurve(curve, params.positionSeconds) / length))
  }

  const totalWeight = words.reduce((sum, word) => sum + word.weight, 0)
  const sungSeconds = Math.min(
    totalWeight * params.secondsPerSyllable,
    (params.lineEndSeconds - line.startSeconds) * LONGEST_SHARE_OF_LINE,
  )
  if (sungSeconds <= 0) return 1

  let spent = ((params.positionSeconds - line.startSeconds) / sungSeconds) * totalWeight
  if (spent <= 0) return 0

  for (const word of words) {
    if (spent < word.syllables) {
      const part = spent / word.syllables
      return Math.min(1, Math.max(0, (word.start + (word.end - word.start) * part) / length))
    }
    // Rest briefly on the word just finished during a punctuation breath.
    if (spent < word.weight) return Math.min(1, Math.max(0, word.end / length))
    spent -= word.weight
  }
  return 1
}

function buildVoiceCurve(
  line: LyricLine,
  lineEndSeconds: number,
  secondsPerSyllable: number,
): VoiceCurve {
  const starts = line.wordStarts
  const letters = [0, ...starts.slice(1).map((word) => word.letter), line.text.length]
  const first = starts[0].seconds
  const last = starts[starts.length - 1]
  const end = Math.max(
    last.endSeconds ??
      line.endSeconds ??
      Math.min(last.seconds + secondsPerSyllable * 2, lineEndSeconds),
    first + LEAST_LINE_SECONDS,
  )
  const times = [...starts.map((word) => word.seconds), end]

  const least = starts.map((_, index) => {
    const slice = line.text.slice(letters[index], letters[index + 1])
    return (
      wordsOf(slice).reduce((sum, word) => sum + word.syllables, 0) * LEAST_SECONDS_PER_SYLLABLE
    )
  })
  const needed = least.reduce((sum, value) => sum + value, 0)
  const fit = needed > end - first ? (end - first) / needed : 1

  for (let index = 1; index < starts.length; index++) {
    times[index] = Math.max(times[index], times[index - 1] + least[index - 1] * fit)
  }
  for (let index = starts.length - 1; index > 0; index--) {
    times[index] = Math.min(times[index], times[index + 1] - least[index] * fit)
  }

  const seconds = [first]
  const reached = [0]
  for (let index = 0; index < starts.length; index++) {
    const ended = starts[index].endSeconds
    if (
      ended !== undefined &&
      ended > seconds[seconds.length - 1] &&
      ended < times[index + 1] - SHORTEST_REST_SECONDS
    ) {
      seconds.push(ended)
      reached.push(letters[index + 1])
    }
    if (times[index + 1] > seconds[seconds.length - 1]) {
      seconds.push(times[index + 1])
      reached.push(letters[index + 1])
    }
  }

  return createVoiceCurve(seconds, reached)
}

/** Fritsch-Carlson monotone cubic Hermite spline (exact port of `voice_curve.dart`). */
function createVoiceCurve(seconds: number[], letters: number[]): VoiceCurve {
  if (seconds.length < 2) {
    return { seconds, letters, speeds: [0] }
  }
  const between: number[] = []
  for (let index = 0; index + 1 < seconds.length; index++) {
    between.push((letters[index + 1] - letters[index]) / (seconds[index + 1] - seconds[index]))
  }
  const speeds: number[] = [between[0]]
  for (let index = 1; index < between.length; index++) {
    const prev = between[index - 1]
    const next = between[index]
    speeds.push(prev === 0 || next === 0 ? 0 : 2 / (1 / prev + 1 / next))
  }
  speeds.push(between[between.length - 1])
  return { seconds, letters, speeds }
}

function evaluateVoiceCurve(curve: VoiceCurve, second: number): number {
  const { seconds, letters, speeds } = curve
  if (seconds.length === 0) return 0
  if (second <= seconds[0]) return letters[0]
  const lastIdx = seconds.length - 1
  if (second >= seconds[lastIdx]) return letters[lastIdx]

  let from = 0
  for (let index = lastIdx - 1; index >= 0; index--) {
    if (seconds[index] <= second) {
      from = index
      break
    }
  }
  const length = seconds[from + 1] - seconds[from]
  const t = (second - seconds[from]) / length
  const back = 1 - t
  return (
    letters[from] * (1 + 2 * t) * back * back +
    speeds[from] * length * t * back * back +
    letters[from + 1] * (3 - 2 * t) * t * t -
    speeds[from + 1] * length * t * t * back
  )
}

function wordsOf(text: string): WeightedWord[] {
  const matches: Array<{ value: string; start: number; end: number }> = []
  WORD_REGEX.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = WORD_REGEX.exec(text)) !== null) {
    if (LETTER_OR_DIGIT.test(match[0])) {
      matches.push({ value: match[0], start: match.index, end: match.index + match[0].length })
    }
  }

  return matches.map((entry, index) => {
    const isLast = index + 1 === matches.length
    const syllables = countSyllables(entry.value) + (isLast ? HELD_SYLLABLES : 0)
    const pause = !isLast && PAUSE_ENDING.test(entry.value) ? PAUSE_SYLLABLES : 0
    return {
      start: entry.start,
      end: entry.end,
      syllables,
      weight: syllables + pause,
    }
  })
}

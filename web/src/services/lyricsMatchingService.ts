import type { Lyrics, LyricsCandidate } from '@/models/lyrics'
import type { Track } from '@/models/track'
import { parseLrc } from '@/services/lrcParserService'
import { comparableText } from '@/services/textComparisonService'

export const MAX_DURATION_DIFFERENCE_SECONDS = 4

const VERSION_WORDS =
  'remaster|remastered|remasterisé|version|edit|live|mono|stereo|mix|feat\\.?|ft\\.?|with|avec|bonus|acoustic|acoustique|from|deluxe'

const VERSION_IN_BRACKETS = new RegExp(
  `\\s*[(\\[][^)\\]]*\\b(?:${VERSION_WORDS})\\b[^)\\]]*[)\\]]`,
  'gi',
)
const VERSION_AFTER_DASH = new RegExp(`\\s+-\\s+.*\\b(?:${VERSION_WORDS})\\b.*$`, 'gi')

export function removeVersionFromTitle(title: string): string {
  return title.replace(VERSION_IN_BRACKETS, '').replace(VERSION_AFTER_DASH, '').trim()
}

export function candidateFromLrclib(record: {
  trackName: string
  artistName: string
  duration: number
  syncedLyrics: string | null
  plainLyrics: string | null
}): LyricsCandidate {
  const timedLines = record.syncedLyrics ? parseLrc(record.syncedLyrics) : []
  const plainLines = record.plainLyrics
    ? record.plainLyrics
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .map((text) => ({
          text,
          startSeconds: null,
          translation: '',
          wordStarts: [],
        }))
    : []

  return {
    title: record.trackName,
    artist: record.artistName,
    durationSeconds: record.duration,
    timedLyrics:
      timedLines.length > 0 ? { lines: timedLines, isTimed: true, isTranslated: false } : null,
    untimedLyrics:
      plainLines.length > 0 ? { lines: plainLines, isTimed: false, isTranslated: false } : null,
  }
}

export function usableLyrics(candidate: LyricsCandidate, track: Track): Lyrics | null {
  const fits =
    track.durationSeconds === 0 ||
    durationDifference(candidate, track) <= MAX_DURATION_DIFFERENCE_SECONDS
  if (candidate.timedLyrics && fits) return candidate.timedLyrics
  return candidate.untimedLyrics
}

export function chooseBestLyrics(candidates: LyricsCandidate[], track: Track): Lyrics | null {
  let best: Lyrics | null = null
  let bestDifference = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const lyrics = usableLyrics(candidate, track)
    if (!lyrics || !isSameSong(candidate, track)) continue
    const difference = durationDifference(candidate, track)
    const isBetter =
      best === null ||
      (lyrics.isTimed && !best.isTimed) ||
      (lyrics.isTimed === best.isTimed && difference < bestDifference)
    if (isBetter) {
      best = lyrics
      bestDifference = difference
    }
  }
  return best
}

function isSameSong(candidate: LyricsCandidate, track: Track): boolean {
  const candidateArtist = comparableText(candidate.artist)
  const trackArtist = comparableText(track.artist)
  if (!candidateArtist || !trackArtist) return false
  const isSameArtist =
    candidateArtist.includes(trackArtist) || trackArtist.includes(candidateArtist)
  return (
    isSameArtist &&
    comparableText(removeVersionFromTitle(candidate.title)) ===
      comparableText(removeVersionFromTitle(track.title))
  )
}

function durationDifference(candidate: LyricsCandidate, track: Track): number {
  return Math.abs(candidate.durationSeconds - track.durationSeconds)
}

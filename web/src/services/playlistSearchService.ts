import type { PlaylistTrack, PlaylistTrackMatch, TextHighlightSpan } from '@/models/playlist'
import { comparableText, foldComparableCharacter } from '@/services/textComparisonService'

const COMBINING_OR_DIACRITIC = /[\p{M}\u064B-\u065F\u0670\u0640]/u

interface IndexedText {
  /** Folded string of letters/digits with non-word characters stripped. */
  readonly folded: string
  /** Maps each folded character index to its `[start, end)` UTF-16 range in the original text. */
  readonly ranges: ReadonlyArray<readonly [number, number]>
}

function indexTextForSearch(text: string): IndexedText {
  let folded = ''
  const ranges: Array<[number, number]> = []
  let offset = 0

  for (const character of text) {
    const start = offset
    const end = offset + character.length
    offset = end

    // Attach trailing combining marks / Arabic tashkeel to the preceding folded glyph
    // so highlighting a base letter also covers its diacritics cleanly.
    if (COMBINING_OR_DIACRITIC.test(character)) {
      if (ranges.length > 0 && ranges[ranges.length - 1][1] === start) {
        ranges[ranges.length - 1][1] = end
      }
      continue
    }

    const mapped = foldComparableCharacter(character)
    if (!mapped) continue

    for (const foldedChar of mapped) {
      folded += foldedChar
      ranges.push([start, end])
    }
  }

  return { folded, ranges }
}

function buildHighlightSpans(
  original: string,
  indexed: IndexedText,
  tokens: readonly string[],
): readonly TextHighlightSpan[] {
  if (!original || tokens.length === 0 || indexed.folded.length === 0) {
    return original ? [{ text: original, hit: false }] : []
  }

  const hits: Array<[number, number]> = []
  for (const token of tokens) {
    let from = 0
    while (from <= indexed.folded.length - token.length) {
      const found = indexed.folded.indexOf(token, from)
      if (found < 0) break
      const origStart = indexed.ranges[found][0]
      const origEnd = indexed.ranges[found + token.length - 1][1]
      hits.push([origStart, origEnd])
      from = found + token.length
    }
  }

  if (hits.length === 0) {
    return [{ text: original, hit: false }]
  }

  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const merged: Array<[number, number]> = []
  for (const range of hits) {
    const last = merged[merged.length - 1]
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1])
    } else {
      merged.push([range[0], range[1]])
    }
  }

  const spans: TextHighlightSpan[] = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) {
      spans.push({ text: original.slice(cursor, start), hit: false })
    }
    spans.push({ text: original.slice(start, end), hit: true })
    cursor = end
  }
  if (cursor < original.length) {
    spans.push({ text: original.slice(cursor), hit: false })
  }

  return spans
}

export function tokenizePlaylistSearchQuery(query: string): readonly string[] {
  const seen = new Set<string>()
  const tokens: string[] = []
  for (const part of query.trim().split(/\s+/)) {
    const folded = comparableText(part)
    if (!folded || seen.has(folded)) continue
    seen.add(folded)
    tokens.push(folded)
  }
  return tokens
}

/**
 * Filters playlist tracks across title, artist, and album with accent-, case-,
 * Russian ё- and Arabic-variant-insensitive multi-token matching, and computes
 * original-text highlight spans for title and artist.
 */
export function filterPlaylistTracks(
  tracks: readonly PlaylistTrack[],
  query: string,
): PlaylistTrackMatch[] {
  const tokens = tokenizePlaylistSearchQuery(query)
  if (tokens.length === 0) {
    return tracks.map((item) => ({
      item,
      titleSpans: item.track.title ? [{ text: item.track.title, hit: false }] : [],
      artistSpans: item.track.artist ? [{ text: item.track.artist, hit: false }] : [],
    }))
  }

  const matches: PlaylistTrackMatch[] = []
  for (const item of tracks) {
    const titleIndexed = indexTextForSearch(item.track.title)
    const artistIndexed = indexTextForSearch(item.track.artist)
    const albumFolded = comparableText(item.track.album)

    const allMatch = tokens.every(
      (token) =>
        titleIndexed.folded.includes(token) ||
        artistIndexed.folded.includes(token) ||
        albumFolded.includes(token),
    )
    if (!allMatch) continue

    matches.push({
      item,
      titleSpans: buildHighlightSpans(item.track.title, titleIndexed, tokens),
      artistSpans: buildHighlightSpans(item.track.artist, artistIndexed, tokens),
    })
  }

  return matches
}

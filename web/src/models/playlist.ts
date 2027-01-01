import type { Track } from '@/models/track'

export const LIKED_SONGS_PLAYLIST_ID = '__liked_songs__'

export interface PlaylistSummary {
  readonly id: string
  readonly name: string
  readonly uri: string
  readonly coverUrl: string
  readonly ownerName: string
  readonly trackCount: number | null
  readonly isLikedSongs: boolean
  readonly snapshotId: string | null
}

export interface PlaylistTrack {
  readonly track: Track
  readonly uri: string
  readonly position: number
}

export interface TextHighlightSpan {
  readonly text: string
  readonly hit: boolean
}

export interface PlaylistTrackMatch {
  readonly item: PlaylistTrack
  readonly titleSpans: readonly TextHighlightSpan[]
  readonly artistSpans: readonly TextHighlightSpan[]
}

export interface PlaylistPage {
  readonly items: PlaylistSummary[]
  readonly nextOffset: number | null
  readonly total: number
}

export interface PlaylistTracksPage {
  readonly items: PlaylistTrack[]
  readonly nextOffset: number | null
  readonly total: number
}

export interface SpotifyDevice {
  readonly id: string
  readonly name: string
  readonly type: string
  readonly isActive: boolean
}

/** A steady hue for a playlist with no cover, so each one keeps its own colour. */
export function playlistHue(name: string): number {
  let hash = 0
  for (const letter of name) hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 100_003
  return hash % 360
}

/** One or two characters to stand in for a missing cover. */
export function playlistInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const first = Array.from(words[0] ?? '')[0] ?? '♪'
  // Only Latin letters stay readable when two are pushed together.
  const isLatin = /^[\p{Script=Latin}\p{N}\s\p{P}]+$/u.test(name)
  const last = isLatin && words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? '') : ''
  return (first + last).toUpperCase()
}

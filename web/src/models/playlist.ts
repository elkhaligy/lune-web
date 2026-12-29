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

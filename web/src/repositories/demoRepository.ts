import { DEMO_LYRICS, DEMO_PALETTE, DEMO_TRACK } from '@/content/demoSong'
import type { Lyrics } from '@/models/lyrics'
import type { CoverPalette, Track } from '@/models/track'

export function findDemoTrack(): Track {
  return DEMO_TRACK
}

export function findDemoLyrics(): Lyrics {
  return DEMO_LYRICS
}

export function findDemoPalette(): CoverPalette {
  return DEMO_PALETTE
}

import { playlistHue, playlistInitials } from '@/models/playlist'
import { describe, expect, it } from 'vitest'
import type { PlaylistTrack } from '@/models/playlist'
import { filterPlaylistTracks, tokenizePlaylistSearchQuery } from '@/services/playlistSearchService'

function makeTrack(
  position: number,
  title: string,
  artist: string,
  album = 'Midnight Album',
): PlaylistTrack {
  return {
    uri: `spotify:track:mock-${position}`,
    position,
    track: {
      id: `mock-${position}`,
      title,
      artist,
      album,
      durationSeconds: 210,
      isAdvertisement: false,
      coverUrl: '',
    },
  }
}

const SAMPLE_TRACKS: PlaylistTrack[] = [
  makeTrack(0, 'Été de verre', 'Marc Delacroix', 'Cœur d’été'),
  makeTrack(1, 'Nuit sur le fleuve', 'Camille Laurent', 'Rives'),
  makeTrack(2, 'ضوء القمر', 'ليلى منصور', 'ليالي القاهرة'),
  makeTrack(3, 'أَنا في المدينَة', 'سارة نديم', 'أصوات'),
  makeTrack(4, 'Звёзды у моря', 'Алина Волкова', 'Северный свет'),
]

describe('playlistSearchService', () => {
  it('returns all tracks unhighlighted when query is empty or whitespace', () => {
    const matches = filterPlaylistTracks(SAMPLE_TRACKS, '   ')
    expect(matches).toHaveLength(SAMPLE_TRACKS.length)
    expect(matches[0].titleSpans).toEqual([{ text: 'Été de verre', hit: false }])
    expect(matches[0].artistSpans).toEqual([{ text: 'Marc Delacroix', hit: false }])
  })

  it('matches French accents and highlights original accented characters', () => {
    const matches = filterPlaylistTracks(SAMPLE_TRACKS, 'ete')
    expect(matches.map((m) => m.item.position)).toEqual([0])
    expect(matches[0].titleSpans).toEqual([
      { text: 'Été', hit: true },
      { text: ' de verre', hit: false },
    ])
  })

  it('matches Russian ё with plain е and highlights original Cyrillic', () => {
    const matches = filterPlaylistTracks(SAMPLE_TRACKS, 'звезды')
    expect(matches.map((m) => m.item.position)).toEqual([4])
    expect(matches[0].titleSpans).toEqual([
      { text: 'Звёзды', hit: true },
      { text: ' у моря', hit: false },
    ])
  })

  it('matches Arabic variants (alef hamza, diacritics, ta marbuta) and keeps diacritics inside highlight', () => {
    const moonMatches = filterPlaylistTracks(SAMPLE_TRACKS, 'قمر')
    expect(moonMatches.map((m) => m.item.position)).toEqual([2])
    expect(moonMatches[0].titleSpans).toEqual([
      { text: 'ضوء ال', hit: false },
      { text: 'قمر', hit: true },
    ])

    const alefMatches = filterPlaylistTracks(SAMPLE_TRACKS, 'انا المدينه')
    expect(alefMatches.map((m) => m.item.position)).toEqual([3])
    expect(alefMatches[0].titleSpans).toEqual([
      { text: 'أَنا', hit: true },
      { text: ' في ', hit: false },
      { text: 'المدينَة', hit: true },
    ])
  })

  it('matches multi-token queries spanning title, artist, and album', () => {
    const titleAndArtist = filterPlaylistTracks(SAMPLE_TRACKS, 'camille fleuve')
    expect(titleAndArtist.map((m) => m.item.position)).toEqual([1])
    expect(titleAndArtist[0].titleSpans.some((s) => s.hit && s.text === 'fleuve')).toBe(true)
    expect(titleAndArtist[0].artistSpans.some((s) => s.hit && s.text === 'Camille')).toBe(true)

    const albumMatch = filterPlaylistTracks(SAMPLE_TRACKS, 'coeur')
    expect(albumMatch.map((m) => m.item.position)).toEqual([0])
  })

  it('deduplicates repeated query tokens', () => {
    expect(tokenizePlaylistSearchQuery('  Été   ete  ')).toEqual(['ete'])
  })
})

describe('stand-in covers', () => {
  it('uses initials, joining two letters only for Latin names', () => {
    expect(playlistInitials('My playlist #7')).toBe('M7')
    expect(playlistInitials('Chill')).toBe('C')
    expect(playlistInitials('ليالي القاهرة')).toBe('ل')
    expect(playlistInitials('✨')).toBe('♪')
  })

  it('keeps one hue per name', () => {
    expect(playlistHue('Chill')).toBe(playlistHue('Chill'))
    expect(playlistHue('Chill')).toBeLessThan(360)
  })
})

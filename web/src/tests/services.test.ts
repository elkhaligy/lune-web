import { describe, expect, it } from 'vitest'
import { cleanWord } from '@/models/word'
import { buildPaletteFromPixels } from '@/services/coverPaletteService'
import { parseLrc } from '@/services/lrcParserService'
import {
  chooseBestLyrics,
  removeVersionFromTitle,
} from '@/services/lyricsMatchingService'
import {
  buildSecondsPerSyllable,
  buildSinging,
  countSyllables,
  isWordTimed,
} from '@/services/singingService'
import { buildSpotifyAuthorizeUrl, validateClientId } from '@/services/spotifyAuthService'
import { comparableText } from '@/services/textComparisonService'
import {
  countDistinctSongs,
  formatWordsExport,
  groupWordsBySong,
  toggleWordInList,
} from '@/services/wordService'

describe('LRC parser & lyrics matching', () => {
  it('parses line and word timestamps in order', () => {
    const lines = parseLrc(
      '[00:10.00] Second line\n[00:02.50] <00:02.50>Bonjour <00:03.20>monde',
    )
    expect(lines).toHaveLength(2)
    expect(lines[0].text).toBe('Bonjour monde')
    expect(lines[0].startSeconds).toBe(2.5)
    expect(lines[0].wordStarts).toEqual([
      { letter: 0, seconds: 2.5 },
      { letter: 8, seconds: 3.2 },
    ])
    expect(lines[1].text).toBe('Second line')
  })

  it('strips remaster and feat tags from titles', () => {
    expect(removeVersionFromTitle('La Vie en Rose - Remastered 2011')).toBe('La Vie en Rose')
    expect(removeVersionFromTitle('Formidable (Live Version)')).toBe('Formidable')
  })

  it('prefers timed lyrics within duration tolerance', () => {
    const track = {
      id: '1',
      title: 'Été - Remastered',
      artist: 'Camille',
      album: 'Album',
      durationSeconds: 180,
      isAdvertisement: false,
      coverUrl: '',
    }
    const chosen = chooseBestLyrics(
      [
        {
          title: 'Ete',
          artist: 'Camille',
          durationSeconds: 182,
          timedLyrics: {
            isTimed: true,
            isTranslated: false,
            lines: [{ text: 'Soleil', startSeconds: 1, translation: '', wordStarts: [] }],
          },
          untimedLyrics: null,
        },
      ],
      track,
    )
    expect(chosen?.isTimed).toBe(true)
    expect(comparableText('Été !')).toBe('ete')
  })
})

describe('Singing & word timing', () => {
  it('counts French syllables without silent trailing e', () => {
    expect(countSyllables('lune')).toBe(1)
    expect(countSyllables('doucement')).toBe(3)
    expect(countSyllables('été')).toBe(2)
  })

  it('advances sungShare smoothly and triggers loop repeat', () => {
    const lyrics = {
      isTimed: true,
      isTranslated: false,
      lines: [
        { text: 'Sous la lune claire', startSeconds: 1, translation: '', wordStarts: [] },
        { text: 'La ville respire', startSeconds: 5, translation: '', wordStarts: [] },
      ],
    }
    const rate = buildSecondsPerSyllable(lyrics)
    expect(isWordTimed(lyrics)).toBe(false)

    const mid = buildSinging(lyrics, {
      positionSeconds: 2.5,
      songDurationSeconds: 10,
      secondsPerSyllable: rate,
      loopedLineIndex: null,
    })
    expect(mid.lineIndex).toBe(0)
    expect(mid.sungShare).toBeGreaterThan(0)
    expect(mid.sungShare).toBeLessThanOrEqual(1)

    const looped = buildSinging(lyrics, {
      positionSeconds: 5.2,
      songDurationSeconds: 10,
      secondsPerSyllable: rate,
      loopedLineIndex: 0,
    })
    expect(looped.repeatFromSeconds).toBe(1)
  })

  it('follows word timestamps with a monotone voice curve and detects word-timed songs', () => {
    const wordTimedLyrics = {
      isTimed: true,
      isTranslated: false,
      lines: [
        {
          text: 'Bonjour le monde',
          startSeconds: 1.0,
          translation: '',
          wordStarts: [
            { letter: 0, seconds: 1.0 },
            { letter: 8, seconds: 1.6 },
            { letter: 11, seconds: 2.0 },
          ],
        },
        {
          text: 'Sous la lune',
          startSeconds: 3.0,
          translation: '',
          wordStarts: [
            { letter: 0, seconds: 3.0 },
            { letter: 5, seconds: 3.4 },
            { letter: 8, seconds: 3.8 },
          ],
        },
      ],
    }
    expect(isWordTimed(wordTimedLyrics)).toBe(true)

    const before = buildSinging(wordTimedLyrics, {
      positionSeconds: 1.0,
      songDurationSeconds: 6,
      secondsPerSyllable: 0.3,
      loopedLineIndex: null,
    })
    const secondWord = buildSinging(wordTimedLyrics, {
      positionSeconds: 1.6,
      songDurationSeconds: 6,
      secondsPerSyllable: 0.3,
      loopedLineIndex: null,
    })
    const thirdWord = buildSinging(wordTimedLyrics, {
      positionSeconds: 2.0,
      songDurationSeconds: 6,
      secondsPerSyllable: 0.3,
      loopedLineIndex: null,
    })

    expect(before.sungShare).toBeCloseTo(0, 3)
    expect(secondWord.sungShare).toBeCloseTo(8 / 'Bonjour le monde'.length, 2)
    expect(thirdWord.sungShare).toBeCloseTo(11 / 'Bonjour le monde'.length, 2)
  })
})

describe('Words, palette, and Spotify auth', () => {
  it('cleans French elisions, deduplicates multi-song occurrences, groups by song, and formats exports', () => {
    expect(cleanWord("L'été,")).toBe('été')
    expect(cleanWord("qu'il")).toBe('il')

    const firstOcc = {
      line: 'Sous la lune claire',
      song: 'Clair de Nuit',
      artist: 'Lune Demo',
      trackId: 'track-1',
      trackUri: 'spotify:track:track-1',
      coverUrl: '',
      lineStartSeconds: 12,
      savedAtMs: 1000,
    }
    const secondOcc = {
      line: 'La lune veille sur nous',
      song: 'Minuit',
      artist: 'Camille',
      trackId: 'track-2',
      trackUri: 'spotify:track:track-2',
      coverUrl: '',
      lineStartSeconds: 65,
      savedAtMs: 2000,
    }

    let list = toggleWordInList([], { word: 'lune', meaning: 'moon', occurrence: firstOcc })
    expect(list).toHaveLength(1)
    expect(countDistinctSongs(list[0])).toBe(1)

    // Saving the same word from a second song deduplicates into one entry with 2 songs.
    list = toggleWordInList(list, { word: 'lune', meaning: 'moon', occurrence: secondOcc })
    expect(list).toHaveLength(1)
    expect(list[0].occurrences).toHaveLength(2)
    expect(countDistinctSongs(list[0])).toBe(2)

    const grouped = groupWordsBySong(list)
    expect(grouped).toHaveLength(2)
    expect(grouped[0].song).toBe('Minuit')
    expect(grouped[1].song).toBe('Clair de Nuit')

    const exported = formatWordsExport(list)
    expect(exported).toContain('lune - moon')
    expect(exported).toContain('Sous la lune claire')
    expect(exported).toContain('Clair de Nuit — Lune Demo (0:12)')
    expect(exported).toContain('Minuit — Camille (1:05)')

    // Toggling the same song/line occurrence removes only that occurrence.
    list = toggleWordInList(list, { word: 'lune', meaning: 'moon', occurrence: secondOcc })
    expect(list).toHaveLength(1)
    expect(list[0].occurrences).toHaveLength(1)
  })

  it('extracts 4 ambient colors from cover pixels', () => {
    const palette = buildPaletteFromPixels([
      { r: 220, g: 40, b: 80 },
      { r: 30, g: 120, b: 220 },
      { r: 250, g: 240, b: 230 },
      { r: 20, g: 20, b: 30 },
    ])
    expect(palette).toHaveLength(4)
  })

  it('validates Spotify client IDs and builds PKCE authorize URLs', () => {
    expect(validateClientId('')).not.toBeNull()
    expect(validateClientId('too-short')).not.toBeNull()
    expect(validateClientId('a1b2c3d4e5f60718293a4b5c6d7e8f90')).toBeNull()

    const url = buildSpotifyAuthorizeUrl({
      clientId: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
      redirectUri: 'http://127.0.0.1:5173/callback',
      codeChallenge: 'challenge123',
    })
    expect(url).toContain('code_challenge_method=S256')
    expect(url).toContain('redirect_uri=http%3A%2F%2F127.0.0.1%3A5173%2Fcallback')
    expect(url).toContain('playlist-read-private')
    expect(url).toContain('playlist-read-collaborative')
    expect(url).toContain('user-library-read')
  })
})

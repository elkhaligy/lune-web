import { describe, expect, it, vi } from 'vitest'
import {
  containsArabic,
  containsNonLatinLetters,
  inferWordSourceLanguage,
  isRightToLeftText,
  languageDisplayName,
  splitLyricSegments,
} from '@/models/textScript'
import { cleanWord } from '@/models/word'
import * as translationRepository from '@/repositories/translationRepository'
import { buildPaletteFromPixels } from '@/services/coverPaletteService'
import { parseLrc } from '@/services/lrcParserService'
import {
  chooseBestLyrics,
  removeVersionFromTitle,
} from '@/services/lyricsMatchingService'
import { translateLyricsLines } from '@/services/lyricsService'
import {
  buildSecondsPerSyllable,
  buildSinging,
  countSyllables,
  isWordTimed,
} from '@/services/singingService'
import {
  buildSpotifyAuthorizeUrl,
  isValidClientId,
  validateClientId,
} from '@/services/spotifyAuthService'
import { comparableText } from '@/services/textComparisonService'
import {
  countDistinctSongs,
  formatWordsExport,
  groupWordsBySong,
  canExplainInContext,
  lookUpContextMeaning,
  lookUpQuickMeaning,
  toggleWordInList,
} from '@/services/wordService'

describe('tappable words', () => {
  const words = (text: string) =>
    splitLyricSegments(text)
      .filter((segment) => segment.isWord)
      .map((segment) => segment.value)

  it('splits Japanese into words, keeping punctuation on its neighbour', () => {
    expect(words('「青い空」を見た。')).toEqual(['「青い', '空」', 'を', '見', 'た。'])
    expect(cleanWord('「青い')).toBe('青い')
  })

  it('leaves spaced scripts whole and covers the line exactly', () => {
    expect(words("L'été, c'est fini !")).toEqual(["L'été,", "c'est", 'fini', '!'])
    const line = '夜の Moonlight、 歌う'
    const segments = splitLyricSegments(line)
    expect(segments.map((segment) => segment.value).join('')).toBe(line)
    expect(segments.every((s) => line.slice(s.start, s.end) === s.value)).toBe(true)
  })
})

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
    expect(comparableText('Звёзды')).toBe(comparableText('Звезды'))
    expect(comparableText('أَنَا وَالحَيَاة')).toBe(comparableText('انا والحياه'))
    expect(comparableText('ليلى')).toBe(comparableText('ليلي'))
  })
})

describe('Multi-language translation, word lookup, and RTL scripts', () => {
  it('detects Arabic, RTL, non-Latin scripts and picks per-word source languages', () => {
    expect(containsArabic('يا ليل')).toBe(true)
    expect(isRightToLeftText('الريح بتكتب أسامينا')).toBe(true)
    expect(isRightToLeftText('La pluie dessine')).toBe(false)
    expect(containsNonLatinLetters('Ветер несёт голоса')).toBe(true)
    expect(containsNonLatinLetters('La pluie')).toBe(false)

    expect(inferWordSourceLanguage('feu', 'fr')).toBe('fr')
    expect(inferWordSourceLanguage('небо', 'ru')).toBe('ru')
    expect(inferWordSourceLanguage('небо', 'fr')).toBe('auto')
    expect(inferWordSourceLanguage('حبيبي', 'ar')).toBe('ar')
    expect(inferWordSourceLanguage('دوست', 'fa')).toBe('fa')
    expect(inferWordSourceLanguage('שלום', 'he')).toBe('he')
    expect(inferWordSourceLanguage('حبيبي', 'fr')).toBe('auto')
    expect(inferWordSourceLanguage('حبيبي', '')).toBe('auto')

    expect(languageDisplayName('ar')).toBe('Arabic')
    expect(languageDisplayName('ru')).toBe('Russian')
    expect(languageDisplayName('fr')).toBe('French')
    expect(languageDisplayName('en')).toBe('')
    expect(languageDisplayName('auto')).toBe('')
  })

  it('cleans French, Russian and Arabic tokens including tatweel and tashkeel', () => {
    expect(cleanWord('«Привет»,')).toBe('привет')
    expect(cleanWord('حبـيـبي،')).toBe('حبيبي')
    expect(cleanWord('قَلْبِي؟')).toBe('قَلْبِي')
  })

  it('counts syllables for Russian, Arabic, Hebrew and Japanese words', () => {
    expect(countSyllables('я')).toBe(1)
    expect(countSyllables('небо')).toBe(2)
    expect(countSyllables('голоса')).toBe(3)
    expect(countSyllables('حب')).toBe(1)
    expect(countSyllables('حبيبي')).toBe(3)
    expect(countSyllables('أسامينا')).toBe(4)
    expect(countSyllables('שלום')).toBe(2)
    expect(countSyllables('さくら')).toBe(3)
  })

  it('translates French, Russian, Arabic and mixed English batches and detects language', async () => {
    const spy = vi.spyOn(translationRepository, 'translateText')
    spy.mockImplementation(async (text, _target, source = 'auto') => {
      if (text.includes('Tell me why')) {
        return { ok: true, data: { text, sourceLanguage: 'en' } }
      }
      if (text.includes('Я тебя')) {
        return { ok: true, data: { text: 'I will never forget you\n', sourceLanguage: 'ru' } }
      }
      if (text.includes('يا حبيبي')) {
        return { ok: true, data: { text: 'Oh my love\n', sourceLanguage: 'ar' } }
      }
      return { ok: true, data: { text: `[${source}] ${text}`, sourceLanguage: source } }
    })

    const mixedResult = await translateLyricsLines({
      isTimed: true,
      isTranslated: false,
      lines: [
        { text: 'Tell me why you go', startSeconds: 0, translation: '', wordStarts: [] },
        { text: 'Я тебя никогда не забуду', startSeconds: 3, translation: '', wordStarts: [] },
        { text: 'يا حبيبي تعال هنا', startSeconds: 6, translation: '', wordStarts: [] },
      ],
    })

    expect(mixedResult.ok).toBe(true)
    if (mixedResult.ok) {
      expect(mixedResult.data.lines.map((line) => line.translation)).toEqual([
        '',
        'I will never forget you',
        'Oh my love',
      ])
      expect(mixedResult.data.language).toBeTruthy()
    }

    const frWord = await lookUpQuickMeaning('feu', 'fr')
    const ruWord = await lookUpQuickMeaning('небо', 'ru')
    const arWord = await lookUpQuickMeaning('حبيبي', 'ar')
    expect(frWord.ok && frWord.data.meaning).toBe('[fr] feu')
    expect(ruWord.ok && ruWord.data.meaning).toBe('[ru] небо')
    expect(arWord.ok && arWord.data.meaning).toBe('[ar] حبيبي')
    spy.mockRestore()
  })

  it('prefers the translation backend when configured and falls back to Google gtx on failure', async () => {
    const hasBackendSpy = vi.spyOn(translationRepository, 'hasTranslationBackend')
    const songBackendSpy = vi.spyOn(translationRepository, 'translateSongWithBackend')
    const wordBackendSpy = vi.spyOn(translationRepository, 'lookupWordWithBackend')
    const gtxSpy = vi.spyOn(translationRepository, 'translateText')

    hasBackendSpy.mockReturnValue(true)
    songBackendSpy.mockResolvedValueOnce({
      ok: true,
      data: {
        sourceLanguage: 'ar',
        dialect: 'Egyptian Arabic',
        translations: ['Oh night, wait for us'],
        cached: false,
        provider: 'gemini',
      },
    })

    const aiLyrics = await translateLyricsLines(
      {
        isTimed: true,
        isTranslated: false,
        lines: [{ text: 'يا ليل استنانا', startSeconds: 1, translation: '', wordStarts: [] }],
      },
      { title: 'Moon Demo', artist: 'Invented' },
    )
    expect(aiLyrics.ok).toBe(true)
    if (aiLyrics.ok) {
      expect(aiLyrics.data.translationSource).toBe('ai')
      expect(aiLyrics.data.dialect).toBe('Egyptian Arabic')
      expect(aiLyrics.data.lines[0].translation).toBe('Oh night, wait for us')
    }
    expect(gtxSpy).not.toHaveBeenCalled()

    // Backend fails -> seamlessly falls back to Google gtx
    songBackendSpy.mockResolvedValueOnce({
      ok: false,
      failure: { kind: 'rateLimited', message: 'Daily cap reached', statusCode: 429 },
    })
    gtxSpy.mockResolvedValueOnce({
      ok: true,
      data: { text: 'Under the moon', sourceLanguage: 'fr' },
    })

    const fallbackLyrics = await translateLyricsLines({
      isTimed: true,
      isTranslated: false,
      lines: [{ text: 'Sous la lune', startSeconds: 1, translation: '', wordStarts: [] }],
    })
    expect(fallbackLyrics.ok).toBe(true)
    if (fallbackLyrics.ok) {
      expect(fallbackLyrics.data.translationSource).toBe('google')
      expect(fallbackLyrics.data.lines[0].translation).toBe('Under the moon')
    }

    // Contextual word lookup succeeds on backend
    wordBackendSpy.mockResolvedValueOnce({
      ok: true,
      data: {
        meaning: 'to miss someone',
        lemma: 'manquer',
        partOfSpeech: 'verb',
        note: 'inverted subject in French',
        cached: true,
        provider: 'martllm',
      },
    })
    expect(canExplainInContext({ line: 'Tu me manques' })).toBe(true)
    expect(canExplainInContext({ line: '  ' })).toBe(false)
    const aiWord = await lookUpContextMeaning('manques', 'fr', { line: 'Tu me manques' })
    expect(aiWord.ok && aiWord.data).toEqual({
      meaning: 'to miss someone',
      lemma: 'manquer',
      partOfSpeech: 'verb',
      note: 'inverted subject in French',
    })

    // The plain translation is asked for separately and never uses the backend.
    gtxSpy.mockResolvedValueOnce({
      ok: true,
      data: { text: 'fire\n', sourceLanguage: 'fr' },
    })
    const quickWord = await lookUpQuickMeaning('feu', 'fr')
    expect(quickWord.ok && quickWord.data).toEqual({ meaning: 'fire' })

    hasBackendSpy.mockRestore()
    songBackendSpy.mockRestore()
    wordBackendSpy.mockRestore()
    gtxSpy.mockRestore()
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
    expect(isValidClientId('')).toBe(false)
    expect(isValidClientId('too-short')).toBe(false)
    expect(isValidClientId('a1b2c3d4e5f60718293a4b5c6d7e8f90')).toBe(true)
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

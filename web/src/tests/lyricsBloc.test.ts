import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Lyrics } from '@/models/lyrics'
import { ok } from '@/models/result'

const mockTranslate = vi.fn()
const mockSave = vi.fn()
const mockAiEnabled = vi.fn(() => true)

const LYRICS: Lyrics = {
  isTimed: false,
  isTranslated: false,
  language: '',
  lines: [{ text: 'Sous la lune', startSeconds: null, translation: '' }],
} as unknown as Lyrics

vi.mock('@/services/lyricsService', () => ({
  findBestLyrics: async () => ok(LYRICS),
  translateLyricsLines: (...args: unknown[]) => mockTranslate(...args),
}))

vi.mock('@/repositories/lyricsRepository', () => ({
  findCachedLyrics: () => null,
  saveCachedLyrics: (...args: unknown[]) => mockSave(...args),
}))

vi.mock('@/repositories/authRepository', () => ({
  findAiEnabled: () => mockAiEnabled(),
  findTargetLanguage: () => 'ar',
}))

vi.mock('@/repositories/playbackRepository', () => {
  const live = {
    mode: 'spotify',
    track: { id: 't1', isAdvertisement: false },
    isPlaying: false,
    positionSeconds: 0,
    durationSeconds: 60,
  }
  return {
    findPlayback: () => live,
    resumeLivePlayback: async () => {},
    seekLivePlayback: async () => {},
    watchPlayback: () => () => {},
    watchTrack: () => () => {},
  }
})

import { lyricsBloc } from '@/blocs/lyricsBloc'

describe('lyricsBloc translation cache', () => {
  beforeEach(() => {
    mockTranslate.mockReset()
    mockSave.mockReset()
  })

  const translateWith = async (translationSource: 'ai' | 'google') => {
    mockTranslate.mockResolvedValue(ok({ ...LYRICS, isTranslated: true, translationSource }))
    await lyricsBloc.getState().retryLyrics()
    return mockSave.mock.calls.map((call) => (call[1] as Lyrics).translationSource)
  }

  it('saves the AI translation', async () => {
    expect(await translateWith('ai')).toContain('ai')
  })

  it('asks for a non-AI translation once the listener turns AI off', async () => {
    mockAiEnabled.mockReturnValueOnce(false)
    await translateWith('google')
    expect(mockTranslate.mock.calls.at(-1)?.[3]).toBe(false)
  })

  it('never saves the Google fallback', async () => {
    expect(await translateWith('google')).not.toContain('google')
  })
})

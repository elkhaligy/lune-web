import { describe, expect, it, vi } from 'vitest'
import { wordsBloc } from '@/blocs/wordsBloc'
import * as translationRepository from '@/repositories/translationRepository'

describe('word card', () => {
  it('keeps the translation and says why the in-song meaning is missing', async () => {
    vi.spyOn(translationRepository, 'hasTranslationBackend').mockReturnValue(true)
    vi.spyOn(translationRepository, 'translateText').mockResolvedValue({
      ok: true,
      data: { text: 'spirit', sourceLanguage: 'fr' },
    })
    vi.spyOn(translationRepository, 'lookupWordWithBackend').mockResolvedValue({
      ok: false,
      failure: { kind: 'rateLimited', message: 'AI limit reached. Try again later.' },
    })

    await wordsBloc.getState().lookUpWord('esprit', 'Un esprit libre', 1, { x: 0, y: 0 }, false, 'fr')

    expect(wordsBloc.getState().screenData.activeLookup).toMatchObject({
      quickMeaning: 'spirit',
      hasContextMeaning: true,
      meaning: null,
      contextError: 'AI limit reached. Try again later.',
      error: null,
      isLoading: false,
    })
    vi.restoreAllMocks()
  })
})

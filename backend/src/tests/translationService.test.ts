import { describe, expect, it, vi } from 'vitest'
import { readConfig } from '../config.ts'
import { createAiUsageRepository } from '../repositories/aiUsageRepository.ts'
import { openDatabase } from '../repositories/db/database.ts'
import type { AiProviderConfig } from '../repositories/rows/translations.ts'
import { createSongTranslationRepository } from '../repositories/songTranslationRepository.ts'
import {
  buildCompletionPayload,
  createTranslationModelRepository,
} from '../repositories/translationModelRepository.ts'
import { createWordLookupRepository } from '../repositories/wordLookupRepository.ts'
import { ErrorCodes } from '../services/common/result.ts'
import type { AiBudgetPolicy } from '../services/common/tokenBudget.ts'
import { createSongTranslationService } from '../services/songTranslationService.ts'
import { createWordLookupService } from '../services/wordLookupService.ts'

const TEST_BUDGET: AiBudgetPolicy = {
  dailyTokensTotal: 50_000,
  dailyTokensPerAddress: 10_000,
  outputTokenWeight: 4,
  requestTimeoutMs: 5_000,
}

describe('provider config & fallback chain', () => {
  it('reads primary + ordered fallbacks (e.g. gemini -> groq -> martllm)', () => {
    const config = readConfig({
      PORT: '3000',
      DATABASE_PATH: ':memory:',
      WEB_ORIGIN: 'https://lune.elkhaligy.net, http://127.0.0.1:5173',
      AI_NAME: 'gemini',
      AI_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
      AI_API_KEY: 'key-1',
      AI_MODEL: 'gemini-2.5-flash',
      AI_FALLBACK_2_NAME: 'martllm',
      AI_FALLBACK_2_BASE_URL: 'https://martllm.example/v1',
      AI_FALLBACK_2_API_KEY: 'key-3',
      AI_FALLBACK_2_MODEL: 'mart-v1',
      AI_FALLBACK_1_NAME: 'groq',
      AI_FALLBACK_1_BASE_URL: 'https://api.groq.com/openai/v1',
      AI_FALLBACK_1_API_KEY: 'key-2',
      AI_FALLBACK_1_MODEL: 'qwen-32b',
    })

    expect(config.webOrigins).toEqual(['https://lune.elkhaligy.net', 'http://127.0.0.1:5173'])
    expect(config.providers.map((p) => p.name)).toEqual(['gemini', 'groq', 'martllm'])
    expect(config.providers.map((p) => p.model)).toEqual([
      'gemini-2.5-flash',
      'qwen-32b',
      'mart-v1',
    ])
  })

  it('sends the price cap and thinking level only to providers that set them', () => {
    const [capped, plain] = readConfig({
      AI_PROVIDERS_JSON: JSON.stringify([
        {
          name: 'martllm',
          apiKey: 'k1',
          model: 'm1',
          maxPrice: { prompt: 0.05, completion: 0.2 },
          reasoningEffort: 'none',
        },
        { name: 'gemini', apiKey: 'k2', model: 'm2' },
      ]),
    }).providers
    const request = { systemPrompt: 's', userPrompt: 'u', maxOutputTokens: 100 }

    expect(buildCompletionPayload(capped, request)).toMatchObject({
      provider: { max_price: { prompt: 0.05, completion: 0.2 } },
      reasoning_effort: 'none',
    })
    expect(buildCompletionPayload(plain, request)).not.toHaveProperty('provider')
    expect(buildCompletionPayload(plain, request)).not.toHaveProperty('reasoning_effort')
  })

  it('falls back across providers on HTTP error and invalid JSON', async () => {
    const providers: AiProviderConfig[] = [
      { name: 'gemini', apiKey: 'k1', model: 'm1' },
      { name: 'groq', apiKey: 'k2', model: 'm2' },
      { name: 'martllm', apiKey: 'k3', model: 'm3' },
    ]
    const tried: string[] = []
    const failures: string[] = []

    const translationModelRepository = createTranslationModelRepository({
      providers,
      timeoutMs: 5_000,
      onProviderFailure: (name, reason) => failures.push(`${name}:${reason}`),
      callProvider: async (provider) => {
        tried.push(provider.name)
        if (provider.name === 'gemini') {
          throw Object.assign(new Error('Rate limit'), { status: 429 })
        }
        if (provider.name === 'groq') {
          return {
            content: '{"broken": true}',
            provider: provider.name,
            model: provider.model,
            inputTokens: 100,
            cachedInputTokens: 0,
            outputTokens: 20,
          }
        }
        return {
          content: JSON.stringify({
            sourceLanguage: 'ar',
            dialect: 'Egyptian Arabic',
            lines: [
              { i: 0, t: 'Oh night, wait for us' },
              { i: 1, t: 'The wind writes our names' },
            ],
          }),
          provider: provider.name,
          model: provider.model,
          inputTokens: 120,
          cachedInputTokens: 0,
          outputTokens: 40,
        }
      },
    })

    const database = openDatabase(':memory:')
    const service = createSongTranslationService({
      songTranslationRepository: createSongTranslationRepository(database),
      aiUsageRepository: createAiUsageRepository(database),
      translationModelRepository,
      unitOfWork: database.unitOfWork,
      budgetPolicy: TEST_BUDGET,
      clock: { nowMs: () => 1_770_000_000_000 },
    })

    const first = await service.translateSongAsync({
      title: 'Moonlight Demo',
      artist: 'Invented Artist',
      targetLanguage: 'en',
      lines: ['يا ليل استنانا', 'الريح بتكتب أسامينا'],
      clientAddress: '10.0.0.1',
    })

    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(first.data.provider).toBe('martllm')
      expect(first.data.cached).toBe(false)
      expect(first.data.sourceLanguage).toBe('ar')
      expect(first.data.dialect).toBe('Egyptian Arabic')
      expect(first.data.translations).toEqual([
        'Oh night, wait for us',
        'The wind writes our names',
      ])
    }
    expect(tried).toEqual(['gemini', 'groq', 'martllm'])
    expect(failures).toHaveLength(2)

    // Second call with identical lyrics (even from another client) hits SQLite cache with 0 AI calls.
    const second = await service.translateSongAsync({
      title: 'Moonlight Demo (Remastered)',
      artist: 'Invented Artist',
      targetLanguage: 'en',
      lines: ['يا ليل استنانا', 'الريح بتكتب أسامينا'],
      clientAddress: '10.0.0.2',
    })
    expect(second.ok).toBe(true)
    if (second.ok) {
      expect(second.data.cached).toBe(true)
      expect(second.data.provider).toBe('martllm')
    }
    expect(tried).toEqual(['gemini', 'groq', 'martllm'])
    database.connection.close()
  })

  it('deduplicates concurrent requests for the same uncached song', async () => {
    const caller = vi.fn(async (provider: AiProviderConfig) => {
      await new Promise((resolve) => setTimeout(resolve, 25))
      return {
        content: JSON.stringify({
          sourceLanguage: 'fr',
          dialect: '',
          lines: [
            { i: 0, t: 'Under the silver moon' },
            { i: 2, t: '' },
          ],
        }),
        provider: provider.name,
        model: provider.model,
        inputTokens: 90,
        cachedInputTokens: 0,
        outputTokens: 30,
      }
    })

    const database = openDatabase(':memory:')
    const service = createSongTranslationService({
      songTranslationRepository: createSongTranslationRepository(database),
      aiUsageRepository: createAiUsageRepository(database),
      translationModelRepository: createTranslationModelRepository({
        providers: [{ name: 'gemini', apiKey: 'k1', model: 'm1' }],
        timeoutMs: 5_000,
        callProvider: caller,
      }),
      unitOfWork: database.unitOfWork,
      budgetPolicy: TEST_BUDGET,
    })

    const [a, b] = await Promise.all([
      service.translateSongAsync({
        title: 'Lune Demo',
        artist: 'Invented',
        targetLanguage: 'en',
        lines: ['Sous la lune claire', '♪', 'Oh yeah'],
        clientAddress: '10.0.0.1',
      }),
      service.translateSongAsync({
        title: 'Lune Demo',
        artist: 'Invented',
        targetLanguage: 'en',
        lines: ['Sous la lune claire', '♪', 'Oh yeah'],
        clientAddress: '10.0.0.2',
      }),
    ])

    expect(caller).toHaveBeenCalledTimes(1)
    expect(a.ok && a.data.translations).toEqual(['Under the silver moon', '', ''])
    expect(b.ok && b.data.translations).toEqual(['Under the silver moon', '', ''])
    database.connection.close()
  })

  it('enforces daily token caps while still serving cached songs', async () => {
    const database = openDatabase(':memory:')
    const service = createSongTranslationService({
      songTranslationRepository: createSongTranslationRepository(database),
      aiUsageRepository: createAiUsageRepository(database),
      translationModelRepository: createTranslationModelRepository({
        providers: [{ name: 'gemini', apiKey: 'k1', model: 'm1' }],
        timeoutMs: 5_000,
        callProvider: async (provider) => ({
          content: JSON.stringify({
            sourceLanguage: 'fr',
            dialect: '',
            lines: [{ i: 0, t: 'Soft morning' }],
          }),
          provider: provider.name,
          model: provider.model,
          inputTokens: 400,
          cachedInputTokens: 0,
          outputTokens: 200,
        }),
      }),
      unitOfWork: database.unitOfWork,
      budgetPolicy: {
        dailyTokensTotal: 5_000,
        dailyTokensPerAddress: 1_000,
        outputTokenWeight: 4,
        requestTimeoutMs: 5_000,
      },
      clock: { nowMs: () => 1_770_000_000_000 },
    })

    const first = await service.translateSongAsync({
      title: 'A',
      artist: 'B',
      targetLanguage: 'en',
      lines: ['Doux matin'],
      clientAddress: '10.0.0.9',
    })
    expect(first.ok).toBe(true)

    const cachedHit = await service.translateSongAsync({
      title: 'A',
      artist: 'B',
      targetLanguage: 'en',
      lines: ['Doux matin'],
      clientAddress: '10.0.0.9',
    })
    expect(cachedHit.ok && cachedHit.data.cached).toBe(true)

    const blocked = await service.translateSongAsync({
      title: 'C',
      artist: 'D',
      targetLanguage: 'en',
      lines: ['Autre chanson'],
      clientAddress: '10.0.0.9',
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.error.code).toBe(ErrorCodes.dailyLimitReached)

    database.connection.close()
  })

  it('caches contextual word lookups by word + line', async () => {
    const caller = vi.fn(async (provider: AiProviderConfig) => ({
      content: JSON.stringify({
        meaning: 'to miss (someone)',
        lemma: 'manquer',
        partOfSpeech: 'verb',
        note: 'French subject and object flip vs English',
      }),
      provider: provider.name,
      model: provider.model,
      inputTokens: 60,
      cachedInputTokens: 0,
      outputTokens: 25,
    }))

    const database = openDatabase(':memory:')
    const wordService = createWordLookupService({
      wordLookupRepository: createWordLookupRepository(database),
      aiUsageRepository: createAiUsageRepository(database),
      translationModelRepository: createTranslationModelRepository({
        providers: [{ name: 'gemini', apiKey: 'k1', model: 'm1' }],
        timeoutMs: 5_000,
        callProvider: caller,
      }),
      unitOfWork: database.unitOfWork,
      budgetPolicy: TEST_BUDGET,
    })

    const first = await wordService.lookupWordAsync({
      word: 'manques',
      line: 'Tu me manques ce soir',
      songLanguage: 'fr',
      targetLanguage: 'en',
      clientAddress: '10.0.0.1',
    })
    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(first.data.meaning).toBe('to miss (someone)')
      expect(first.data.lemma).toBe('manquer')
      expect(first.data.partOfSpeech).toBe('verb')
      expect(first.data.cached).toBe(false)
    }

    const second = await wordService.lookupWordAsync({
      word: 'manques',
      line: 'Tu me manques ce soir',
      songLanguage: 'fr',
      targetLanguage: 'en',
      clientAddress: '10.0.0.5',
    })
    expect(second.ok && second.data.cached).toBe(true)
    expect(caller).toHaveBeenCalledTimes(1)
    database.connection.close()
  })
})

describe('per-request provider timeout', () => {
  it('shortens the configured timeout so the fallback can answer in time', async () => {
    const seen: number[] = []
    const repository = createTranslationModelRepository({
      providers: [{ name: 'martllm', apiKey: 'k1', model: 'm1' }],
      timeoutMs: 25_000,
      onProviderFailure: () => {},
      callProvider: async (_provider, _request, timeoutMs) => {
        seen.push(timeoutMs)
        throw new Error('down')
      },
    })
    const request = { systemPrompt: 's', userPrompt: 'u', maxOutputTokens: 10 }

    await repository.completeJsonAsync({ ...request, timeoutMs: 5_500 }, () => null)
    await repository.completeJsonAsync({ ...request, timeoutMs: 60_000 }, () => null)

    expect(seen).toEqual([5_500, 25_000])
  })
})

describe('daily limit enforcement', () => {
  const setUp = (content: string) => {
    const database = openDatabase(':memory:')
    const aiUsageRepository = createAiUsageRepository(database)
    const callProvider = vi.fn(async (provider: AiProviderConfig) => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      return {
        content,
        provider: provider.name,
        model: provider.model,
        inputTokens: 300,
        cachedInputTokens: 0,
        outputTokens: 50,
      }
    })
    const service = createWordLookupService({
      wordLookupRepository: createWordLookupRepository(database),
      aiUsageRepository,
      translationModelRepository: createTranslationModelRepository({
        providers: [{ name: 'martllm', apiKey: 'k1', model: 'm1' }],
        timeoutMs: 5_000,
        onProviderFailure: () => {},
        callProvider,
      }),
      unitOfWork: database.unitOfWork,
      budgetPolicy: { ...TEST_BUDGET, dailyTokensPerAddress: 2_000 },
      clock: { nowMs: () => 1_770_000_000_000 },
    })
    const lookUp = (word: string) =>
      service.lookupWordAsync({
        word,
        line: 'Sous la lune claire',
        targetLanguage: 'en',
        clientAddress: '10.0.0.5',
      })
    const used = () => aiUsageRepository.findWeightedTokens('2026-02-02', '__global__')
    return { database, callProvider, lookUp, used }
  }

  it('stops simultaneous requests once their charges reach the limit', async () => {
    const { database, callProvider, lookUp, used } = setUp('{"meaning":"moon"}')
    const results = await Promise.all(['sous', 'la', 'lune', 'claire'].map(lookUp))

    expect(callProvider).toHaveBeenCalledTimes(2)
    expect(results.filter((result) => result.ok)).toHaveLength(2)
    expect(used()).toBe(2 * 500)
    database.connection.close()
  })

  it('counts tokens billed for a rejected answer', async () => {
    const { database, lookUp, used } = setUp('not json')
    const result = await lookUp('lune')

    expect(result.ok).toBe(false)
    expect(used()).toBe(500)
    database.connection.close()
  })
})

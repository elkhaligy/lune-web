import { describe, expect, it } from 'vitest'
import type { RequestLogEntry } from '../api/middleware/requestLogging.ts'
import type { ServerConfig } from '../config.ts'
import type { AuthRepository } from '../repositories/authRepository.ts'
import { createTranslationModelRepository } from '../repositories/translationModelRepository.ts'
import { createServerAsync } from '../server.ts'

function baseConfig(): ServerConfig {
  return {
    port: 3000,
    databasePath: ':memory:',
    webOrigins: ['https://lune.elkhaligy.net'],
    auth: null,
    providers: [],
    budgetPolicy: {
      dailyTokensTotal: 100_000,
      dailyTokensPerAddress: 20_000,
      outputTokenWeight: 4,
      requestTimeoutMs: 5_000,
    },
  }
}

function fakeAuthRepository(): AuthRepository {
  return {
    isConfigured: true,
    handleAsync: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    async findSessionUserAsync(headers: Headers) {
      if (headers.get('authorization') === 'Bearer valid-user') {
        return {
          id: 'user-1',
          name: 'Shehab',
          email: 'shehab@example.com',
          image: null,
        }
      }
      return null
    },
  }
}

describe('HTTP API', () => {
  it('returns health status, structured logs, and AI_UNAVAILABLE when unconfigured', async () => {
    const logs: RequestLogEntry[] = []
    const server = await createServerAsync(baseConfig(), {
      requestLogger: (entry) => logs.push(entry),
    })
    try {
      const health = await server.app.request('/health')
      expect(health.status).toBe(200)
      expect(await health.json()).toEqual({
        ok: true,
        authConfigured: false,
        aiConfigured: false,
        providers: [],
      })

      const authDisabled = await server.app.request('/api/auth/get-session')
      expect(authDisabled.status).toBe(503)
      expect(await authDisabled.json()).toMatchObject({ code: 'AUTH_UNAVAILABLE' })

      const response = await server.app.request('/v1/translations/song', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://lune.elkhaligy.net',
          'x-request-id': 'req-test-1',
        },
        body: JSON.stringify({
          title: 'Demo',
          artist: 'Artist',
          lines: ['Bonjour le monde'],
        }),
      })
      expect(response.status).toBe(503)
      expect(response.headers.get('access-control-allow-origin')).toBe('https://lune.elkhaligy.net')
      expect(response.headers.get('x-request-id')).toBe('req-test-1')
      expect(await response.json()).toMatchObject({ code: 'AI_UNAVAILABLE' })
      expect(logs).toHaveLength(1)
      expect(logs[0]).toMatchObject({
        level: 'warn',
        requestId: 'req-test-1',
        path: '/v1/translations/song',
        status: 503,
        errorCode: 'AI_UNAVAILABLE',
      })
    } finally {
      server.close()
    }
  })

  it('serves /v1/me and syncs user preferences across devices for signed-in users', async () => {
    const server = await createServerAsync(baseConfig(), {
      authRepository: fakeAuthRepository(),
      requestLogger: () => {},
    })
    try {
      const unauth = await server.app.request('/v1/me')
      expect(unauth.status).toBe(401)
      expect(await unauth.json()).toMatchObject({ code: 'UNAUTHORIZED' })

      const initial = await server.app.request('/v1/me', {
        headers: { authorization: 'Bearer valid-user' },
      })
      expect(initial.status).toBe(200)
      expect(await initial.json()).toEqual({
        user: {
          id: 'user-1',
          name: 'Shehab',
          email: 'shehab@example.com',
          image: null,
        },
        preferences: {
          targetLanguage: 'en',
          spotifyClientId: '',
        },
      })

      const invalidKey = await server.app.request('/v1/me/preferences', {
        method: 'PUT',
        headers: {
          authorization: 'Bearer valid-user',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ spotifyClientId: 'too-short' }),
      })
      expect(invalidKey.status).toBe(400)

      const validClientId = 'a84f91e04b2d8819e30c1234c72b92c1'
      const saved = await server.app.request('/v1/me/preferences', {
        method: 'PUT',
        headers: {
          authorization: 'Bearer valid-user',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          targetLanguage: 'fr',
          spotifyClientId: validClientId,
        }),
      })
      expect(saved.status).toBe(200)
      expect(await saved.json()).toEqual({
        targetLanguage: 'fr',
        spotifyClientId: validClientId,
      })

      const after = await server.app.request('/v1/me', {
        headers: { authorization: 'Bearer valid-user' },
      })
      expect(await after.json()).toMatchObject({
        preferences: {
          targetLanguage: 'fr',
          spotifyClientId: validClientId,
        },
      })
    } finally {
      server.close()
    }
  })

  it('validates payloads and serves cached song & word responses with X-Cache header', async () => {
    const logs: RequestLogEntry[] = []
    const translationModelRepository = createTranslationModelRepository({
      providers: [{ name: 'gemini', apiKey: 'k1', model: 'gemini-2.5-flash' }],
      timeoutMs: 5_000,
      callProvider: async (provider, request) => {
        if (request.userPrompt.includes('"lines"')) {
          return {
            content: JSON.stringify({
              sourceLanguage: 'ru',
              dialect: '',
              lines: [{ i: 0, t: 'The wind carries voices' }],
            }),
            provider: provider.name,
            model: provider.model,
            inputTokens: 50,
            cachedInputTokens: 0,
            outputTokens: 15,
          }
        }
        return {
          content: JSON.stringify({
            meaning: 'voices',
            lemma: 'голос',
            partOfSpeech: 'noun',
            note: 'plural of voice',
          }),
          provider: provider.name,
          model: provider.model,
          inputTokens: 40,
          cachedInputTokens: 0,
          outputTokens: 15,
        }
      },
    })

    const server = await createServerAsync(baseConfig(), {
      translationModelRepository,
      rateLimitPerMinute: 20,
      requestLogger: (entry) => logs.push(entry),
    })
    try {
      const bad = await server.app.request('/v1/translations/song', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lines: [] }),
      })
      expect(bad.status).toBe(400)
      expect(await bad.json()).toMatchObject({ code: 'INVALID_REQUEST' })

      const songMiss = await server.app.request('/v1/translations/song', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Wind Song',
          artist: 'Demo',
          lines: ['Ветер несёт голоса'],
        }),
      })
      expect(songMiss.status).toBe(200)
      expect(songMiss.headers.get('x-cache')).toBe('MISS')
      expect(await songMiss.json()).toEqual({
        sourceLanguage: 'ru',
        dialect: '',
        translations: ['The wind carries voices'],
        cached: false,
        provider: 'gemini',
      })

      const songHit = await server.app.request('/v1/translations/song', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Wind Song',
          artist: 'Demo',
          lines: ['Ветер несёт голоса'],
        }),
      })
      expect(songHit.status).toBe(200)
      expect(songHit.headers.get('x-cache')).toBe('HIT')

      const wordMiss = await server.app.request('/v1/translations/word', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          word: 'голоса',
          line: 'Ветер несёт голоса',
          songLanguage: 'ru',
        }),
      })
      expect(wordMiss.status).toBe(200)
      expect(wordMiss.headers.get('x-cache')).toBe('MISS')
      expect(await wordMiss.json()).toEqual({
        meaning: 'voices',
        lemma: 'голос',
        partOfSpeech: 'noun',
        note: 'plural of voice',
        cached: false,
        provider: 'gemini',
      })
      expect(logs.map((entry) => entry.cache)).toEqual([undefined, 'MISS', 'HIT', 'MISS'])
    } finally {
      server.close()
    }
  })

  it('enforces per-IP rate limiting on /v1/*', async () => {
    const server = await createServerAsync(baseConfig(), {
      rateLimitPerMinute: 2,
      requestLogger: () => {},
    })
    try {
      const send = () =>
        server.app.request('/v1/translations/song', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': '203.0.113.7',
          },
          body: JSON.stringify({ title: 'T', artist: 'A', lines: ['♪'] }),
        })

      expect((await send()).status).toBe(200)
      expect((await send()).status).toBe(200)
      const third = await send()
      expect(third.status).toBe(429)
      expect(await third.json()).toMatchObject({ code: 'RATE_LIMITED' })
    } finally {
      server.close()
    }
  })
})

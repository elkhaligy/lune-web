import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { createMiddleware } from 'hono/factory'
import { validator } from 'hono/validator'
import type { AuthService } from '../services/authService.ts'
import { ErrorCodes } from '../services/common/result.ts'
import type { AuthUserOutput } from '../services/outputs/auth.ts'
import type { SongTranslationService } from '../services/songTranslationService.ts'
import type { UserPreferencesService } from '../services/userPreferencesService.ts'
import type { WordLookupService } from '../services/wordLookupService.ts'
import {
  toAccountMeResponse,
  toSaveUserPreferencesInput,
  toUserPreferencesResponse,
} from './mapping/preferencesMapping.ts'
import {
  toErrorHttp,
  toLookupWordInput,
  toLookupWordResponse,
  toTranslateSongInput,
  toTranslateSongResponse,
} from './mapping/translationMapping.ts'
import { addressOf, createAddressRateLimit } from './middleware/rateLimit.ts'
import { createRequestLogging, type RequestLogger } from './middleware/requestLogging.ts'
import { saveUserPreferencesRequestSchema } from './requests/preferences.ts'
import { lookupWordRequestSchema, translateSongRequestSchema } from './requests/translations.ts'
import type { HealthResponse } from './responses/translations.ts'

export interface AppParts {
  readonly authService: AuthService
  readonly userPreferencesService: UserPreferencesService
  readonly songTranslationService: SongTranslationService
  readonly wordLookupService: WordLookupService
  readonly webOrigins: readonly string[]
  readonly providers: readonly string[]
  readonly rateLimitPerMinute?: number
  readonly requestLogger?: RequestLogger
}

type AppVariables = {
  errorCode?: string
  sessionUser?: AuthUserOutput
}

/** Layer 1 HTTP boundary: validate XRequest -> map to XInput -> call Service -> map to XResponse. */
export function createApp(parts: AppParts) {
  const allowedOrigins = new Set(parts.webOrigins)

  const requireSignedIn = createMiddleware<{ Variables: AppVariables }>(async (context, next) => {
    const user = await parts.authService.findSessionUserAsync(context.req.raw.headers)
    if (user == null) {
      context.set('errorCode', ErrorCodes.unauthorized)
      const http = toErrorHttp({
        code: ErrorCodes.unauthorized,
        message: 'Sign in with Google first.',
      })
      return context.json(http.body, http.status)
    }
    context.set('sessionUser', user)
    await next()
  })

  return new Hono<{ Variables: AppVariables }>()
    .use(
      cors({
        origin: (origin) => (allowedOrigins.has(origin) ? origin : ''),
        credentials: true,
        allowMethods: ['GET', 'POST', 'PUT', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
        exposeHeaders: ['set-auth-token', 'X-Cache', 'X-Request-Id'],
      }),
    )
    .use(bodyLimit({ maxSize: 64 * 1024 }))
    .get('/health', (context) => {
      const response: HealthResponse = {
        ok: true,
        authConfigured: parts.authService.isConfigured,
        aiConfigured: parts.providers.length > 0,
        providers: parts.providers,
      }
      return context.json(response)
    })
    .on(['GET', 'POST'], '/api/auth/*', (context) =>
      parts.authService.handleAuthRequestAsync(context.req.raw),
    )
    .use('/v1/*', createRequestLogging(parts.requestLogger))
    .use('/v1/*', createAddressRateLimit(parts.rateLimitPerMinute))
    .get('/v1/me', requireSignedIn, (context) => {
      const user = context.get('sessionUser')!
      const result = parts.userPreferencesService.getPreferences({ userId: user.id })
      if (!result.ok) {
        context.set('errorCode', result.error.code)
        const http = toErrorHttp(result.error)
        return context.json(http.body, http.status)
      }
      return context.json(toAccountMeResponse(user, result.data))
    })
    .put(
      '/v1/me/preferences',
      requireSignedIn,
      validator('json', (body, context) => {
        const parsed = saveUserPreferencesRequestSchema.safeParse(body)
        if (parsed.success) return parsed.data
        context.set('errorCode', ErrorCodes.invalidRequest)
        const http = toErrorHttp({
          code: ErrorCodes.invalidRequest,
          message: 'Invalid preferences payload.',
        })
        return context.json(http.body, http.status)
      }),
      (context) => {
        const user = context.get('sessionUser')!
        const input = toSaveUserPreferencesInput(user.id, context.req.valid('json'))
        const result = parts.userPreferencesService.savePreferences(input)
        if (!result.ok) {
          context.set('errorCode', result.error.code)
          const http = toErrorHttp(result.error)
          return context.json(http.body, http.status)
        }
        return context.json(toUserPreferencesResponse(result.data))
      },
    )
    .post(
      '/v1/translations/song',
      validator('json', (body, context) => {
        const parsed = translateSongRequestSchema.safeParse(body)
        if (parsed.success) return parsed.data
        context.set('errorCode', ErrorCodes.invalidRequest)
        const http = toErrorHttp({
          code: ErrorCodes.invalidRequest,
          message: 'Invalid song translation payload.',
        })
        return context.json(http.body, http.status)
      }),
      async (context) => {
        const user = await parts.authService.findSessionUserAsync(context.req.raw.headers)
        const input = toTranslateSongInput(
          context.req.valid('json'),
          addressOf(context),
          user?.id,
        )
        const result = await parts.songTranslationService.translateSongAsync(input)
        if (!result.ok) {
          context.set('errorCode', result.error.code)
          const http = toErrorHttp(result.error)
          return context.json(http.body, http.status)
        }
        context.header('x-cache', result.data.cached ? 'HIT' : 'MISS')
        return context.json(toTranslateSongResponse(result.data))
      },
    )
    .post(
      '/v1/translations/word',
      validator('json', (body, context) => {
        const parsed = lookupWordRequestSchema.safeParse(body)
        if (parsed.success) return parsed.data
        context.set('errorCode', ErrorCodes.invalidRequest)
        const http = toErrorHttp({
          code: ErrorCodes.invalidRequest,
          message: 'Invalid word lookup payload.',
        })
        return context.json(http.body, http.status)
      }),
      async (context) => {
        const user = await parts.authService.findSessionUserAsync(context.req.raw.headers)
        const input = toLookupWordInput(context.req.valid('json'), addressOf(context), user?.id)
        const result = await parts.wordLookupService.lookupWordAsync(input)
        if (!result.ok) {
          context.set('errorCode', result.error.code)
          const http = toErrorHttp(result.error)
          return context.json(http.body, http.status)
        }
        context.header('x-cache', result.data.cached ? 'HIT' : 'MISS')
        return context.json(toLookupWordResponse(result.data))
      },
    )
}

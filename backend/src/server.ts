import { createApp } from './api/app.ts'
import type { RequestLogger } from './api/middleware/requestLogging.ts'
import type { ServerConfig } from './config.ts'
import { createAiUsageRepository } from './repositories/aiUsageRepository.ts'
import {
  createAuthRepositoryAsync,
  type AuthRepository,
} from './repositories/authRepository.ts'
import { openDatabase } from './repositories/db/database.ts'
import { createSongTranslationRepository } from './repositories/songTranslationRepository.ts'
import {
  createTranslationModelRepository,
  type TranslationModelRepository,
} from './repositories/translationModelRepository.ts'
import { createUserPreferencesRepository } from './repositories/userPreferencesRepository.ts'
import { createWordLookupRepository } from './repositories/wordLookupRepository.ts'
import { createAuthService } from './services/authService.ts'
import type { Clock } from './services/common/result.ts'
import { createSongTranslationService } from './services/songTranslationService.ts'
import { createUserPreferencesService } from './services/userPreferencesService.ts'
import { createWordLookupService } from './services/wordLookupService.ts'

export interface CreateServerOptions {
  readonly authRepository?: AuthRepository
  readonly translationModelRepository?: TranslationModelRepository
  readonly rateLimitPerMinute?: number
  readonly clock?: Clock
  readonly requestLogger?: RequestLogger
}

/** Composition root: wires Repositories -> Services -> Api. */
export async function createServerAsync(
  config: ServerConfig,
  options: CreateServerOptions = {},
) {
  const database = openDatabase(config.databasePath)
  const songTranslationRepository = createSongTranslationRepository(database)
  const wordLookupRepository = createWordLookupRepository(database)
  const aiUsageRepository = createAiUsageRepository(database)
  const userPreferencesRepository = createUserPreferencesRepository(database)

  const authRepository =
    options.authRepository ?? (await createAuthRepositoryAsync(database, config.auth))

  const translationModelRepository =
    options.translationModelRepository ??
    createTranslationModelRepository({
      providers: config.providers,
      timeoutMs: config.budgetPolicy.requestTimeoutMs,
    })

  const authService = createAuthService({ authRepository })

  const userPreferencesService = createUserPreferencesService({
    userPreferencesRepository,
    clock: options.clock,
  })

  const songTranslationService = createSongTranslationService({
    songTranslationRepository,
    aiUsageRepository,
    translationModelRepository,
    unitOfWork: database.unitOfWork,
    budgetPolicy: config.budgetPolicy,
    clock: options.clock,
  })

  const wordLookupService = createWordLookupService({
    wordLookupRepository,
    aiUsageRepository,
    translationModelRepository,
    unitOfWork: database.unitOfWork,
    budgetPolicy: config.budgetPolicy,
    clock: options.clock,
  })

  const app = createApp({
    authService,
    userPreferencesService,
    songTranslationService,
    wordLookupService,
    webOrigins: config.webOrigins,
    providers: translationModelRepository.providerNames,
    rateLimitPerMinute: options.rateLimitPerMinute,
    requestLogger: options.requestLogger,
  })

  return {
    app,
    close: () => database.connection.close(),
  }
}

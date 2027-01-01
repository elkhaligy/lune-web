import type { AiUsageRepository } from '../repositories/aiUsageRepository.ts'
import type { UnitOfWork } from '../repositories/db/database.ts'
import type { SongTranslationRepository } from '../repositories/songTranslationRepository.ts'
import type { TranslationModelRepository } from '../repositories/translationModelRepository.ts'
import { hashAddress, hashLyrics } from './common/hashing.ts'
import { err, ErrorCodes, ok, systemClock, type Clock, type Result } from './common/result.ts'
import {
  computeWeightedTokens,
  estimateWeightedTokens,
  GLOBAL_USAGE_BUCKET,
  utcDayString,
  type AiBudgetPolicy,
} from './common/tokenBudget.ts'
import type { TranslateSongInput } from './inputs/translations.ts'
import type { TranslateSongOutput } from './outputs/translations.ts'
import {
  buildSongTranslationPrompts,
  extractTranslatableLines,
  parseSongTranslationResponse,
  SONG_PROMPT_VERSION,
} from './prompts/translationPrompts.ts'

/** The app waits 40s, so two providers must fit inside that. */
const PROVIDER_TIMEOUT_MS = 18_000

export function createSongTranslationService(parts: {
  songTranslationRepository: SongTranslationRepository
  aiUsageRepository: AiUsageRepository
  translationModelRepository: TranslationModelRepository
  unitOfWork: UnitOfWork
  budgetPolicy: AiBudgetPolicy
  clock?: Clock
}) {
  const clock = parts.clock ?? systemClock
  const inFlight = new Map<string, Promise<Result<TranslateSongOutput>>>()

  return {
    async translateSongAsync(
      input: TranslateSongInput,
    ): Promise<Result<TranslateSongOutput>> {
      const targetLanguage = input.targetLanguage.trim().toLowerCase() || 'en'
      const indexedLines = extractTranslatableLines(input.lines)
      if (indexedLines.length === 0) {
        return ok({
          sourceLanguage: '',
          dialect: '',
          translations: Array<string>(input.lines.length).fill(''),
          cached: true,
          provider: 'none',
        })
      }

      const lyricsHash = hashLyrics(input.lines)
      const cachedRow = parts.songTranslationRepository.findTranslation(
        lyricsHash,
        targetLanguage,
        SONG_PROMPT_VERSION,
      )
      if (cachedRow != null && cachedRow.translations.length === input.lines.length) {
        return ok({
          sourceLanguage: cachedRow.sourceLanguage,
          dialect: cachedRow.dialect,
          translations: cachedRow.translations,
          cached: true,
          provider: cachedRow.provider,
        })
      }

      const flightKey = `${lyricsHash}:${targetLanguage}:${SONG_PROMPT_VERSION}`
      const pending = inFlight.get(flightKey)
      if (pending != null) return pending

      const work = (async (): Promise<Result<TranslateSongOutput>> => {
        if (!parts.translationModelRepository.isConfigured) {
          return err(
            ErrorCodes.aiUnavailable,
            'AI translation is not configured on the server.',
          )
        }

        const day = utcDayString(clock.nowMs())
        const callerBucket =
          input.userId != null && input.userId.trim().length > 0
            ? `user:${input.userId.trim()}`
            : hashAddress(input.clientAddress)

        if (
          parts.aiUsageRepository.findWeightedTokens(day, GLOBAL_USAGE_BUCKET) >=
          parts.budgetPolicy.dailyTokensTotal
        ) {
          return err(
            ErrorCodes.dailyLimitReached,
            'Daily translation budget reached. Try again tomorrow.',
          )
        }
        if (
          parts.aiUsageRepository.findWeightedTokens(day, callerBucket) >=
          parts.budgetPolicy.dailyTokensPerAddress
        ) {
          return err(
            ErrorCodes.dailyLimitReached,
            'Your daily translation limit was reached. Try again tomorrow.',
          )
        }

        const { systemPrompt, userPrompt } = buildSongTranslationPrompts(
          { title: input.title, artist: input.artist, targetLanguage },
          indexedLines,
        )
        const expectedIndices = indexedLines.map((line) => line.i)
        const maxOutputTokens = Math.min(8192, Math.max(1200, indexedLines.length * 45))

        // No `await` between the limit check above and this charge.
        const estimate = estimateWeightedTokens(
          systemPrompt + userPrompt,
          maxOutputTokens,
          parts.budgetPolicy.outputTokenWeight,
        )
        const startedAt = clock.nowMs()
        parts.unitOfWork.runInTransaction(() => {
          parts.aiUsageRepository.recordUsage(day, GLOBAL_USAGE_BUCKET, estimate, startedAt)
          parts.aiUsageRepository.recordUsage(day, callerBucket, estimate, startedAt)
        })
        const settle = (weighted: number) => {
          const delta = weighted - estimate
          parts.aiUsageRepository.adjustUsage(day, GLOBAL_USAGE_BUCKET, delta, clock.nowMs())
          parts.aiUsageRepository.adjustUsage(day, callerBucket, delta, clock.nowMs())
        }

        const outcome = await parts.translationModelRepository.completeJsonAsync(
          { systemPrompt, userPrompt, maxOutputTokens, timeoutMs: PROVIDER_TIMEOUT_MS },
          (raw) =>
            parseSongTranslationResponse(raw, input.lines.length, expectedIndices, targetLanguage),
        )
        if (!outcome.ok) {
          const { inputTokens, cachedInputTokens, outputTokens } = outcome.usage
          parts.unitOfWork.runInTransaction(() =>
            settle(
              inputTokens + outputTokens === 0
                ? 0
                : computeWeightedTokens(
                    inputTokens,
                    cachedInputTokens,
                    outputTokens,
                    parts.budgetPolicy.outputTokenWeight,
                  ),
            ),
          )
          return err(
            ErrorCodes.aiUnavailable,
            `All AI providers failed (${outcome.reason}).`,
          )
        }

        const { data, provider, model, inputTokens, cachedInputTokens, outputTokens } =
          outcome.value
        // A provider that reports no usage is charged the estimate.
        const weighted =
          inputTokens + outputTokens === 0
            ? estimate
            : computeWeightedTokens(
                inputTokens,
                cachedInputTokens,
                outputTokens,
                parts.budgetPolicy.outputTokenWeight,
              )
        const doneAt = clock.nowMs()

        parts.unitOfWork.runInTransaction(() => {
          settle(weighted)
          parts.songTranslationRepository.saveTranslation({
            lyricsHash,
            targetLanguage,
            promptVersion: SONG_PROMPT_VERSION,
            sourceLanguage: data.sourceLanguage,
            dialect: data.dialect,
            translations: data.translations,
            provider,
            model,
            createdAt: doneAt,
          })
        })

        return ok({
          sourceLanguage: data.sourceLanguage,
          dialect: data.dialect,
          translations: data.translations,
          cached: false,
          provider,
        })
      })()

      inFlight.set(flightKey, work)
      try {
        return await work
      } finally {
        inFlight.delete(flightKey)
      }
    },
  }
}

export type SongTranslationService = ReturnType<typeof createSongTranslationService>

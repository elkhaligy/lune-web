import type { AiUsageRepository } from '../repositories/aiUsageRepository.ts'
import type { UnitOfWork } from '../repositories/db/database.ts'
import type { TranslationModelRepository } from '../repositories/translationModelRepository.ts'
import type { WordLookupRepository } from '../repositories/wordLookupRepository.ts'
import { hashAddress, hashWordContext } from './common/hashing.ts'
import { err, ErrorCodes, ok, systemClock, type Clock, type Result } from './common/result.ts'
import {
  computeWeightedTokens,
  estimateWeightedTokens,
  GLOBAL_USAGE_BUCKET,
  utcDayString,
  type AiBudgetPolicy,
} from './common/tokenBudget.ts'
import type { LookupWordInput } from './inputs/translations.ts'
import type { LookupWordOutput } from './outputs/translations.ts'
import {
  buildWordLookupPrompts,
  parseWordLookupResponse,
  WORD_PROMPT_VERSION,
} from './prompts/translationPrompts.ts'

/** The app waits 12s, so two providers must fit inside that. */
const PROVIDER_TIMEOUT_MS = 5_500

export function createWordLookupService(parts: {
  wordLookupRepository: WordLookupRepository
  aiUsageRepository: AiUsageRepository
  translationModelRepository: TranslationModelRepository
  unitOfWork: UnitOfWork
  budgetPolicy: AiBudgetPolicy
  clock?: Clock
}) {
  const clock = parts.clock ?? systemClock
  const inFlight = new Map<string, Promise<Result<LookupWordOutput>>>()

  return {
    async lookupWordAsync(input: LookupWordInput): Promise<Result<LookupWordOutput>> {
      const targetLanguage = input.targetLanguage.trim().toLowerCase() || 'en'
      const lookupHash = hashWordContext(input.word, input.line, input.songLanguage)

      const cachedRow = parts.wordLookupRepository.findLookup(
        lookupHash,
        targetLanguage,
        WORD_PROMPT_VERSION,
      )
      if (cachedRow != null) {
        return ok({
          meaning: cachedRow.meaning,
          lemma: cachedRow.lemma,
          partOfSpeech: cachedRow.partOfSpeech,
          note: cachedRow.note,
          cached: true,
          provider: cachedRow.provider,
        })
      }

      const flightKey = `${lookupHash}:${targetLanguage}:${WORD_PROMPT_VERSION}`
      const pending = inFlight.get(flightKey)
      if (pending != null) return pending

      const work = (async (): Promise<Result<LookupWordOutput>> => {
        if (!parts.translationModelRepository.isConfigured) {
          return err(
            ErrorCodes.aiUnavailable,
            'AI word lookup is not configured on the server.',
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

        const { systemPrompt, userPrompt } = buildWordLookupPrompts({
          word: input.word,
          line: input.line,
          prevLine: input.prevLine,
          nextLine: input.nextLine,
          songLanguage: input.songLanguage,
          targetLanguage,
        })

        // No `await` between the limit check above and this charge.
        const estimate = estimateWeightedTokens(
          systemPrompt + userPrompt,
          220,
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
          { systemPrompt, userPrompt, maxOutputTokens: 220, timeoutMs: PROVIDER_TIMEOUT_MS },
          parseWordLookupResponse,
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
          parts.wordLookupRepository.saveLookup({
            lookupHash,
            targetLanguage,
            promptVersion: WORD_PROMPT_VERSION,
            meaning: data.meaning,
            lemma: data.lemma,
            partOfSpeech: data.partOfSpeech,
            note: data.note,
            provider,
            model,
            createdAt: doneAt,
          })
        })

        return ok({
          meaning: data.meaning,
          lemma: data.lemma,
          partOfSpeech: data.partOfSpeech,
          note: data.note,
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

export type WordLookupService = ReturnType<typeof createWordLookupService>

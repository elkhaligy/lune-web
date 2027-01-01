import OpenAI from 'openai'
import type {
  AiProviderConfig,
  ModelCompletionRequestRow,
  ModelCompletionRow,
  ParsedModelCompletionRow,
} from './rows/translations.ts'

export type ModelCallOutcome<T> =
  | { readonly ok: true; readonly value: ParsedModelCompletionRow<T> }
  | { readonly ok: false; readonly reason: string; readonly usage: TokenUsage }

/** Tokens billed across every provider that answered, including rejected answers. */
export interface TokenUsage {
  readonly inputTokens: number
  readonly cachedInputTokens: number
  readonly outputTokens: number
}

export interface TranslationModelRepository {
  readonly isConfigured: boolean
  readonly providerNames: readonly string[]
  completeJsonAsync<T>(
    request: ModelCompletionRequestRow,
    parse: (rawContent: string) => T | null,
  ): Promise<ModelCallOutcome<T>>
}

type ProviderCaller = (
  provider: AiProviderConfig,
  request: ModelCompletionRequestRow,
  timeoutMs: number,
) => Promise<ModelCompletionRow>

function isUnsupportedResponseFormatError(error: unknown): boolean {
  if (error == null || typeof error !== 'object') return false
  const status = 'status' in error ? Number(error.status) : 0
  if (status !== 400 && status !== 422) return false
  const message = 'message' in error ? String(error.message).toLowerCase() : ''
  return message.includes('response_format') || message.includes('json_object')
}

/** Chat request body, including the optional per-provider price cap and thinking level. */
export function buildCompletionPayload(
  provider: AiProviderConfig,
  request: ModelCompletionRequestRow,
) {
  return {
    model: provider.model,
    temperature: 0.2,
    max_tokens: request.maxOutputTokens,
    messages: [
      { role: 'system' as const, content: request.systemPrompt },
      { role: 'user' as const, content: request.userPrompt },
    ],
    ...(provider.maxPrice != null ? { provider: { max_price: provider.maxPrice } } : {}),
    ...(provider.reasoningEffort != null
      ? { reasoning_effort: provider.reasoningEffort }
      : {}),
  }
}

async function callOpenAiCompatibleProviderAsync(
  provider: AiProviderConfig,
  request: ModelCompletionRequestRow,
  timeoutMs: number,
): Promise<ModelCompletionRow> {
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseUrl || undefined,
    timeout: timeoutMs,
    maxRetries: 0,
  })

  const basePayload = buildCompletionPayload(provider, request)

  let completion
  try {
    completion = await client.chat.completions.create({
      ...basePayload,
      response_format: { type: 'json_object' },
    })
  } catch (error) {
    // Some OpenAI-compatible gateways reject response_format; retry once without it.
    if (!isUnsupportedResponseFormatError(error)) throw error
    completion = await client.chat.completions.create(basePayload)
  }

  const content = completion.choices[0]?.message?.content ?? ''
  const usage = completion.usage
  const cachedTokens = usage?.prompt_tokens_details?.cached_tokens ?? 0

  return {
    content,
    finishReason: completion.choices[0]?.finish_reason ?? '',
    provider: provider.name,
    model: completion.model || provider.model,
    inputTokens: usage?.prompt_tokens ?? 0,
    cachedInputTokens: cachedTokens,
    outputTokens: usage?.completion_tokens ?? 0,
  }
}

function summarizeError(error: unknown): string {
  if (error == null || typeof error !== 'object') return 'unknown error'
  const status = 'status' in error && error.status ? `HTTP ${String(error.status)}` : ''
  const message = 'message' in error && error.message ? String(error.message) : ''
  return [status, message].filter(Boolean).join(': ').slice(0, 160) || 'unknown error'
}

/**
 * External AI provider repository (mirrors Jeraan's ChatModelRepository).
 * Tries configured OpenAI-compatible providers in order (primary -> fallback 1 -> fallback 2 ...).
 */
export function createTranslationModelRepository(options: {
  providers: readonly AiProviderConfig[]
  timeoutMs: number
  callProvider?: ProviderCaller
  onProviderFailure?: (providerName: string, reason: string) => void
}): TranslationModelRepository {
  const providers = options.providers.filter(
    (provider) => provider.apiKey.trim().length > 0 && provider.model.trim().length > 0,
  )
  const callProvider = options.callProvider ?? callOpenAiCompatibleProviderAsync
  const onFailure =
    options.onProviderFailure ??
    ((providerName: string, reason: string) => {
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'ai_provider_failed',
          provider: providerName,
          reason,
        }),
      )
    })

  return {
    isConfigured: providers.length > 0,
    providerNames: providers.map((provider) => provider.name),

    async completeJsonAsync<T>(
      request: ModelCompletionRequestRow,
      parse: (rawContent: string) => T | null,
    ): Promise<ModelCallOutcome<T>> {
      const usage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }
      if (providers.length === 0) {
        return { ok: false, reason: 'no AI provider configured', usage }
      }

      let lastReason = 'all providers failed'
      for (const provider of providers) {
        try {
          const response = await callProvider(
            provider,
            request,
            Math.min(options.timeoutMs, request.timeoutMs ?? options.timeoutMs),
          )
          usage.inputTokens += response.inputTokens
          usage.cachedInputTokens += response.cachedInputTokens
          usage.outputTokens += response.outputTokens
          const parsed = parse(response.content)
          if (parsed == null) {
            // "length" means the answer was cut off at max_tokens.
            lastReason = `invalid structured response (finish_reason=${response.finishReason || 'unknown'})`
            onFailure(provider.name, lastReason)
            continue
          }
          return {
            ok: true,
            value: {
              data: parsed,
              provider: response.provider,
              model: response.model,
              ...usage,
            },
          }
        } catch (error) {
          lastReason = summarizeError(error)
          onFailure(provider.name, lastReason)
        }
      }

      return { ok: false, reason: lastReason, usage }
    },
  }
}

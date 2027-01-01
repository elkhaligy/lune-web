export interface AiProviderConfig {
  readonly name: string
  readonly baseUrl?: string
  readonly apiKey: string
  readonly model: string
  /** $ per 1M tokens; sent as MartLLM's `provider.max_price`. */
  readonly maxPrice?: { readonly prompt: number; readonly completion: number }
  readonly reasoningEffort?: 'none' | 'minimal' | 'low' | 'medium' | 'high'
}

export interface SongTranslationRow {
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
  readonly provider: string
  readonly model: string
}

export interface SaveSongTranslationRow {
  readonly lyricsHash: string
  readonly targetLanguage: string
  readonly promptVersion: number
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
  readonly provider: string
  readonly model: string
  readonly createdAt: number
}

export interface WordLookupRow {
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
  readonly provider: string
  readonly model: string
}

export interface SaveWordLookupRow {
  readonly lookupHash: string
  readonly targetLanguage: string
  readonly promptVersion: number
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
  readonly provider: string
  readonly model: string
  readonly createdAt: number
}

export interface ModelCompletionRequestRow {
  readonly systemPrompt: string
  readonly userPrompt: string
  readonly maxOutputTokens: number
  /** Per-provider limit, short enough for the fallback to answer before the app gives up. */
  readonly timeoutMs?: number
}

export interface ModelCompletionRow {
  readonly content: string
  readonly finishReason?: string
  readonly provider: string
  readonly model: string
  readonly inputTokens: number
  readonly cachedInputTokens: number
  readonly outputTokens: number
}

export interface ParsedModelCompletionRow<T> {
  readonly data: T
  readonly provider: string
  readonly model: string
  readonly inputTokens: number
  readonly cachedInputTokens: number
  readonly outputTokens: number
}

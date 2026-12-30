import type { ErrorCode } from '../../services/common/result.ts'

export interface HealthResponse {
  readonly ok: true
  readonly authConfigured: boolean
  readonly aiConfigured: boolean
  readonly providers: readonly string[]
}

export interface TranslateSongResponse {
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
  readonly cached: boolean
  readonly provider: string
}

export interface LookupWordResponse {
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
  readonly cached: boolean
  readonly provider: string
}

export interface ErrorResponse {
  readonly code: ErrorCode
  readonly error: string
}

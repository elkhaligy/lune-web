import { ErrorCodes, type AppError } from '../../services/common/result.ts'
import type { LookupWordInput, TranslateSongInput } from '../../services/inputs/translations.ts'
import type { LookupWordOutput, TranslateSongOutput } from '../../services/outputs/translations.ts'
import type { LookupWordRequest, TranslateSongRequest } from '../requests/translations.ts'
import type {
  ErrorResponse,
  LookupWordResponse,
  TranslateSongResponse,
} from '../responses/translations.ts'

export function toTranslateSongInput(
  request: TranslateSongRequest,
  clientAddress: string,
  userId?: string,
): TranslateSongInput {
  return {
    title: request.title,
    artist: request.artist,
    targetLanguage: request.targetLanguage,
    lines: request.lines,
    clientAddress,
    userId,
  }
}

export function toTranslateSongResponse(output: TranslateSongOutput): TranslateSongResponse {
  return {
    sourceLanguage: output.sourceLanguage,
    dialect: output.dialect,
    translations: output.translations,
    cached: output.cached,
    provider: output.provider,
  }
}

export function toLookupWordInput(
  request: LookupWordRequest,
  clientAddress: string,
  userId?: string,
): LookupWordInput {
  return {
    word: request.word,
    line: request.line,
    prevLine: request.prevLine,
    nextLine: request.nextLine,
    songLanguage: request.songLanguage,
    targetLanguage: request.targetLanguage,
    clientAddress,
    userId,
  }
}

export function toLookupWordResponse(output: LookupWordOutput): LookupWordResponse {
  return {
    meaning: output.meaning,
    lemma: output.lemma,
    partOfSpeech: output.partOfSpeech,
    note: output.note,
    cached: output.cached,
    provider: output.provider,
  }
}

export function toErrorHttp(error: AppError): {
  readonly status: 400 | 401 | 429 | 502 | 503
  readonly body: ErrorResponse
} {
  switch (error.code) {
    case ErrorCodes.invalidRequest:
      return { status: 400, body: { code: error.code, error: error.message } }
    case ErrorCodes.unauthorized:
      return { status: 401, body: { code: error.code, error: error.message } }
    case ErrorCodes.dailyLimitReached:
    case ErrorCodes.rateLimited:
      return { status: 429, body: { code: error.code, error: error.message } }
    case ErrorCodes.authUnavailable:
    case ErrorCodes.aiUnavailable:
      return { status: 503, body: { code: error.code, error: error.message } }
    case ErrorCodes.translationFailed:
      return { status: 502, body: { code: error.code, error: error.message } }
  }
}

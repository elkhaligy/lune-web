import {
  fetchBackendSongTranslation,
  fetchBackendWordLookup,
  isLuneBackendConfigured,
  type BackendSongTranslation,
  type BackendWordLookup,
} from '@/api/luneBackendApi'
import { fetchGoogleTranslation, type TranslationResult } from '@/api/translateApi'
import type { Result } from '@/models/result'

export type { BackendSongTranslation, BackendWordLookup, TranslationResult }

export function hasTranslationBackend(): boolean {
  return isLuneBackendConfigured()
}

export function translateSongWithBackend(params: {
  title: string
  artist: string
  lines: readonly string[]
  targetLanguage: string
}): Promise<Result<BackendSongTranslation>> {
  return fetchBackendSongTranslation(params)
}

export function lookupWordWithBackend(params: {
  word: string
  line: string
  prevLine?: string
  nextLine?: string
  songLanguage?: string
  targetLanguage: string
}): Promise<Result<BackendWordLookup>> {
  return fetchBackendWordLookup(params)
}

export function translateText(
  text: string,
  targetLanguage: string,
  sourceLanguage = 'auto',
): Promise<Result<TranslationResult>> {
  return fetchGoogleTranslation(text, targetLanguage, sourceLanguage)
}

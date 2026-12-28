import { fetchGoogleTranslation, type TranslationResult } from '@/api/translateApi'
import type { Result } from '@/models/result'

export function translateText(
  text: string,
  targetLanguage: string,
  sourceLanguage = 'auto',
): Promise<Result<TranslationResult>> {
  return fetchGoogleTranslation(text, targetLanguage, sourceLanguage)
}

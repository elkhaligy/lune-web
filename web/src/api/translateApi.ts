import { err, ok, type Result } from '@/models/result'

export interface TranslationResult {
  readonly text: string
  readonly sourceLanguage: string
}

/**
 * Unofficial Google Translate endpoint (supports CORS).
 * Matches Lune's `TranslateApiRepository`.
 */
export async function fetchGoogleTranslation(
  text: string,
  targetLanguage: string,
  sourceLanguage = 'auto',
): Promise<Result<TranslationResult>> {
  try {
    const query = new URLSearchParams({
      client: 'gtx',
      sl: sourceLanguage,
      tl: targetLanguage,
      dt: 't',
    })
    const response = await fetch(
      `https://translate.googleapis.com/translate_a/single?${query.toString()}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({ q: text }),
      },
    )
    if (response.status === 429) {
      return err('rateLimited', 'Google Translate rate limit reached. Try again shortly.', 429)
    }
    if (!response.ok) {
      return err('network', `Translation failed (${response.status}).`, response.status)
    }
    const answer = (await response.json()) as unknown
    if (Array.isArray(answer) && Array.isArray(answer[0])) {
      const translated = (answer[0] as unknown[])
        .map((sentence) => (Array.isArray(sentence) && typeof sentence[0] === 'string' ? sentence[0] : ''))
        .join('')
      const detected = typeof answer[2] === 'string' ? answer[2] : sourceLanguage
      return ok({ text: translated, sourceLanguage: detected })
    }
    return err('unknown', 'Unexpected answer from Google Translate.')
  } catch {
    return err('network', 'Could not reach Google Translate.')
  }
}

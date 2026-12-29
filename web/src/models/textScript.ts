const ARABIC_LETTERS =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
const RTL_LETTERS =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u0780-\u07BF\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g
const CYRILLIC_LETTERS = /[\u0400-\u04FF]/
const LATIN_LETTERS = /\p{Script=Latin}/u
const ANY_LETTER = /\p{L}/gu

const CYRILLIC_LANGUAGES = new Set([
  'be',
  'bg',
  'kk',
  'ky',
  'mk',
  'mn',
  'ru',
  'sr',
  'tg',
  'uk',
])

const NON_LATIN_LANGUAGES = new Set([
  'ar',
  'be',
  'bg',
  'bn',
  'el',
  'fa',
  'he',
  'hi',
  'iw',
  'ja',
  'ka',
  'kk',
  'ko',
  'ky',
  'mk',
  'mn',
  'ru',
  'sr',
  'tg',
  'th',
  'uk',
  'ur',
  'zh',
  'zh-cn',
  'zh-tw',
])

/** Whether `text` contains Arabic script letters. */
export function containsArabic(text: string): boolean {
  return ARABIC_LETTERS.test(text)
}

/** Whether `text` contains any Unicode letter outside the Latin script. */
export function containsNonLatinLetters(text: string): boolean {
  const letters = text.match(ANY_LETTER)
  if (!letters) return false
  return letters.some((letter) => !LATIN_LETTERS.test(letter))
}

/** Whether `text` reads right-to-left (Arabic, Hebrew, etc.). */
export function isRightToLeftText(text: string): boolean {
  const rtlMatches = text.match(RTL_LETTERS)
  if (!rtlMatches || rtlMatches.length === 0) return false
  const totalLetters = text.match(ANY_LETTER)?.length ?? rtlMatches.length
  const ltrCount = totalLetters - rtlMatches.length
  return rtlMatches.length >= ltrCount
}

/**
 * Picks the best Google Translate source language code for a single `word`.
 *
 * Short Latin words (such as French "feu" or "toi") are often misdetected as
 * English with `auto`, so the song's detected language is used when its script
 * matches the word. Non-Latin words pick their script or `auto` so a French
 * song hint never blocks an Arabic or Cyrillic lookup.
 */
export function inferWordSourceLanguage(word: string, songLanguage = ''): string {
  const normalized = songLanguage.trim().toLowerCase()
  if (containsArabic(word)) {
    return normalized === 'fa' || normalized === 'ur' ? normalized : 'ar'
  }
  if (CYRILLIC_LETTERS.test(word)) {
    return CYRILLIC_LANGUAGES.has(normalized) ? normalized : 'auto'
  }
  if (
    LATIN_LETTERS.test(word) &&
    normalized.length > 0 &&
    normalized !== 'auto' &&
    normalized !== 'en' &&
    !NON_LATIN_LANGUAGES.has(normalized)
  ) {
    return normalized
  }
  return 'auto'
}

const ARABIC_LETTERS =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
const RTL_LETTERS =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u0780-\u07BF\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g
const HEBREW_LETTERS = /[\u0590-\u05FF]/
const CYRILLIC_LETTERS = /[\u0400-\u04FF]/
const GREEK_LETTERS = /[\u0370-\u03FF\u1F00-\u1FFF]/
const HANGUL_LETTERS = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/
const KANA_LETTERS = /[\u3040-\u30FF]/
const HAN_LETTERS = /[\u3400-\u4DBF\u4E00-\u9FFF]/
const DEVANAGARI_LETTERS = /[\u0900-\u097F]/
const THAI_LETTERS = /[\u0E00-\u0E7F]/
const LATIN_LETTERS = /\p{Script=Latin}/u
const ANY_LETTER = /\p{L}/gu

const ARABIC_SCRIPT_LANGUAGES = new Set(['ar', 'ckb', 'fa', 'ku', 'ps', 'sd', 'ug', 'ur'])
const HEBREW_LANGUAGES = new Set(['he', 'iw', 'yi'])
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
const DEVANAGARI_LANGUAGES = new Set(['hi', 'mr', 'ne', 'sa'])
const NON_LATIN_LANGUAGES = new Set([
  ...ARABIC_SCRIPT_LANGUAGES,
  ...HEBREW_LANGUAGES,
  ...CYRILLIC_LANGUAGES,
  ...DEVANAGARI_LANGUAGES,
  'am',
  'bn',
  'el',
  'gu',
  'hy',
  'ja',
  'ka',
  'km',
  'kn',
  'ko',
  'lo',
  'ml',
  'my',
  'or',
  'pa',
  'si',
  'ta',
  'te',
  'th',
  'zh',
  'zh-cn',
  'zh-tw',
])

const FALLBACK_LANGUAGE_NAMES: Record<string, string> = {
  ar: 'Arabic',
  de: 'German',
  es: 'Spanish',
  fa: 'Persian',
  fr: 'French',
  he: 'Hebrew',
  hi: 'Hindi',
  it: 'Italian',
  iw: 'Hebrew',
  ja: 'Japanese',
  ko: 'Korean',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  uk: 'Ukrainian',
  ur: 'Urdu',
  zh: 'Chinese',
  'zh-cn': 'Chinese',
  'zh-tw': 'Chinese',
}

let cachedDisplayNames: Intl.DisplayNames | null | undefined

function getDisplayNames(): Intl.DisplayNames | null {
  if (cachedDisplayNames !== undefined) return cachedDisplayNames
  try {
    cachedDisplayNames = new Intl.DisplayNames(['en'], { type: 'language' })
  } catch {
    cachedDisplayNames = null
  }
  return cachedDisplayNames
}

/** Whether `text` contains Arabic-script cursive letters (Arabic, Persian, Urdu, etc.). */
export function containsArabic(text: string): boolean {
  return ARABIC_LETTERS.test(text)
}

/** Whether `text` contains any Unicode letter outside the Latin script. */
export function containsNonLatinLetters(text: string): boolean {
  const letters = text.match(ANY_LETTER)
  if (!letters) return false
  return letters.some((letter) => !LATIN_LETTERS.test(letter))
}

/** Whether `text` reads right-to-left (Arabic, Persian, Urdu, Hebrew, Syriac, Thaana). */
export function isRightToLeftText(text: string): boolean {
  const rtlMatches = text.match(RTL_LETTERS)
  if (!rtlMatches || rtlMatches.length === 0) return false
  const totalLetters = text.match(ANY_LETTER)?.length ?? rtlMatches.length
  const ltrCount = totalLetters - rtlMatches.length
  return rtlMatches.length >= ltrCount
}

/** Human-readable English name for a detected language code, or empty for English/unknown/auto. */
export function languageDisplayName(code = ''): string {
  const normalized = code.trim().toLowerCase()
  if (!normalized || normalized === 'auto' || normalized === 'en') return ''
  const base = normalized.split('-')[0]
  if (FALLBACK_LANGUAGE_NAMES[normalized]) return FALLBACK_LANGUAGE_NAMES[normalized]
  if (FALLBACK_LANGUAGE_NAMES[base]) return FALLBACK_LANGUAGE_NAMES[base]
  try {
    const resolved = getDisplayNames()?.of(base)
    if (resolved && resolved.toLowerCase() !== base) return resolved
  } catch {
    // Fall back to uppercase code below.
  }
  return normalized.toUpperCase()
}

/**
 * Picks the best Google Translate source language code for a single `word`.
 *
 * Uses `songLanguage` whenever the word's script matches that language (so
 * short words like French "feu" or Persian/Urdu words aren't misdetected),
 * and falls back to `auto` otherwise—with no hardcoded language assumption.
 */
export function inferWordSourceLanguage(word: string, songLanguage = ''): string {
  const normalized = songLanguage.trim().toLowerCase()
  if (!normalized || normalized === 'auto' || normalized === 'en') return 'auto'
  const base = normalized.split('-')[0]

  if (ARABIC_LETTERS.test(word)) {
    return ARABIC_SCRIPT_LANGUAGES.has(normalized) || ARABIC_SCRIPT_LANGUAGES.has(base)
      ? normalized
      : 'auto'
  }
  if (HEBREW_LETTERS.test(word)) {
    return HEBREW_LANGUAGES.has(normalized) ? normalized : 'auto'
  }
  if (CYRILLIC_LETTERS.test(word)) {
    return CYRILLIC_LANGUAGES.has(normalized) ? normalized : 'auto'
  }
  if (GREEK_LETTERS.test(word)) {
    return base === 'el' ? normalized : 'auto'
  }
  if (HANGUL_LETTERS.test(word)) {
    return base === 'ko' ? normalized : 'auto'
  }
  if (KANA_LETTERS.test(word)) {
    return base === 'ja' ? normalized : 'auto'
  }
  if (HAN_LETTERS.test(word)) {
    return base === 'zh' || base === 'ja' ? normalized : 'auto'
  }
  if (DEVANAGARI_LETTERS.test(word)) {
    return DEVANAGARI_LANGUAGES.has(base) ? normalized : 'auto'
  }
  if (THAI_LETTERS.test(word)) {
    return base === 'th' ? normalized : 'auto'
  }
  if (
    LATIN_LETTERS.test(word) &&
    !NON_LATIN_LANGUAGES.has(normalized) &&
    !NON_LATIN_LANGUAGES.has(base)
  ) {
    return normalized
  }
  return 'auto'
}

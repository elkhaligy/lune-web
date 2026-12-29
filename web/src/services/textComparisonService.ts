const ACCENTED =
  'àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįıĵķĺļľŀłñńņňòóôõöøōŏőŕŗřśŝşšţťŧùúûüũūŭůűųŵýÿŷźżž'
const PLAIN =
  'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiiijklllllnnnnooooooooorrrsssstttuuuuuuuuuuwyyyzzz'
const ARABIC_ALEF = /[أإآٱ]/
const ARABIC_DIACRITIC = /[\u064B-\u065F\u0670\u0640]/
const COMBINING_MARK = /\p{M}/u
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u

/**
 * Folds a single character for accent-, case-, Russian ё- and Arabic-variant-insensitive
 * comparison. Returns '' for punctuation, whitespace, tatweel and diacritics.
 */
export function foldComparableCharacter(character: string): string {
  if (ARABIC_DIACRITIC.test(character) || COMBINING_MARK.test(character)) {
    return ''
  }
  const lower = character.toLowerCase()
  if (lower === 'œ') return 'oe'
  if (lower === 'æ') return 'ae'
  if (lower === 'ß') return 'ss'
  if (lower === 'ё') return 'е'
  if (ARABIC_ALEF.test(lower)) return 'ا'
  if (lower === 'ى') return 'ي'
  if (lower === 'ة') return 'ه'

  const accentedIndex = ACCENTED.indexOf(lower)
  const folded = accentedIndex < 0 ? lower : PLAIN[accentedIndex]
  return LETTER_OR_DIGIT.test(folded) ? folded : ''
}

/**
 * Letters and digits only, without accents, Arabic variants or capitals:
 * "Été !" becomes "ete", "Звёзды" matches "Звезды", "أنا" matches "انا".
 */
export function comparableText(text: string): string {
  let result = ''
  for (const character of text) {
    result += foldComparableCharacter(character)
  }
  return result
}

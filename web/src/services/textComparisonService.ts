const ACCENTED =
  'àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįıĵķĺļľŀłñńņňòóôõöøōŏőŕŗřśŝşšţťŧùúûüũūŭůűųŵýÿŷźżž'
const PLAIN =
  'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiiijklllllnnnnooooooooorrrsssstttuuuuuuuuuuwyyyzzz'
const ARABIC_ALEF = /[أإآٱ]/g
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]/gu

/**
 * Letters and digits only, without accents, Arabic variants or capitals:
 * "Été !" becomes "ete", "Звёзды" matches "Звезды", "أنا" matches "انا".
 */
export function comparableText(text: string): string {
  const folded = text
    .replaceAll('\u0640', '')
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replaceAll('ß', 'ss')
    .replaceAll('ё', 'е')
    .replace(ARABIC_ALEF, 'ا')
    .replaceAll('ى', 'ي')
    .replaceAll('ة', 'ه')
    .split('')
    .map((character) => {
      const index = ACCENTED.indexOf(character)
      return index < 0 ? character : PLAIN[index]
    })
    .join('')
  return folded.replace(NOT_LETTER_OR_DIGIT, '')
}

const ACCENTED =
  'àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįıĵķĺļľŀłñńņňòóôõöøōŏőŕŗřśŝşšţťŧùúûüũūŭůűųŵýÿŷźżž'
const PLAIN =
  'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiiijklllllnnnnooooooooorrrsssstttuuuuuuuuuuwyyyzzz'
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]/gu

/** Letters and digits only, without accents or capitals: "Été !" becomes "ete". */
export function comparableText(text: string): string {
  const folded = text
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replaceAll('ß', 'ss')
    .split('')
    .map((character) => {
      const index = ACCENTED.indexOf(character)
      return index < 0 ? character : PLAIN[index]
    })
    .join('')
  return folded.replace(NOT_LETTER_OR_DIGIT, '')
}

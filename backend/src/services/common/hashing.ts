import { createHash } from 'node:crypto'

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function hashLyrics(lines: readonly string[]): string {
  const normalized = lines
    .map((line) => line.normalize('NFC').replace(/\s+/g, ' ').trim())
    .join('\n')
  return sha256(normalized)
}

export function hashWordContext(word: string, line: string, songLanguage = ''): string {
  const key = [
    word.normalize('NFC').trim().toLowerCase(),
    line.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(),
    songLanguage.trim().toLowerCase(),
  ].join('\u001f')
  return sha256(key)
}

export function hashAddress(address: string): string {
  return `addr:${sha256(address.trim() || 'unknown').slice(0, 24)}`
}

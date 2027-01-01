import { z } from 'zod'
import type { LookupWordInput, TranslateSongInput } from '../inputs/translations.ts'

export const SONG_PROMPT_VERSION = 1
export const WORD_PROMPT_VERSION = 2

const LETTER_REGEX = /\p{L}/u

const songResponseSchema = z.object({
  sourceLanguage: z.string().max(24).default(''),
  dialect: z.string().max(64).default(''),
  lines: z.array(
    z.object({
      i: z.number().int().min(0),
      t: z.string().max(600),
    }),
  ),
})

const wordResponseSchema = z.object({
  meaning: z.string().min(1).max(200),
  lemma: z.string().max(100).optional().default(''),
  partOfSpeech: z.string().max(40).optional().default(''),
  note: z.string().max(180).optional().default(''),
})

export interface IndexedLine {
  readonly i: number
  readonly text: string
}

export function extractTranslatableLines(lines: readonly string[]): IndexedLine[] {
  const indexed: IndexedLine[] = []
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (!LETTER_REGEX.test(trimmed)) continue
    indexed.push({ i, text: trimmed })
  }
  return indexed
}

export function buildSongTranslationPrompts(
  input: Pick<TranslateSongInput, 'title' | 'artist' | 'targetLanguage'>,
  indexedLines: readonly IndexedLine[],
): { systemPrompt: string; userPrompt: string } {
  const target = input.targetLanguage.trim().toLowerCase()
  const systemPrompt = [
    'You are an expert song lyric translator for language learners.',
    `Translate every numbered lyric line into natural, idiomatic "${target}" while keeping 1:1 line alignment.`,
    'Rules:',
    '- Read the full song first so poetic enjambment, pronouns, metaphors, slang, and idioms make sense in context.',
    '- Recognize spoken dialects accurately (e.g. Egyptian, Levantine, Gulf, Maghrebi Arabic; French slang/verlan/contractions; Russian colloquialisms).',
    '- Keep each translation concise and faithful to the sung meaning on that specific line.',
    `- If a line is already in "${target}" or is pure vocalization (oh, la la, yeah, ah), set "t" to "".`,
    '- Return ONLY valid JSON matching: {"sourceLanguage":"<ISO-639-1 code e.g. fr, ar, ru>","dialect":"<specific dialect e.g. Egyptian Arabic, or empty string>","lines":[{"i":0,"t":"..."}]}',
    '- Include every input index "i" exactly once.',
  ].join('\n')

  const userPrompt = JSON.stringify({
    title: input.title.trim(),
    artist: input.artist.trim(),
    targetLanguage: target,
    lines: indexedLines,
  })

  return { systemPrompt, userPrompt }
}

export function buildWordLookupPrompts(
  input: Omit<LookupWordInput, 'clientAddress'>,
): { systemPrompt: string; userPrompt: string } {
  const target = input.targetLanguage.trim().toLowerCase()
  const systemPrompt = [
    'You are a concise dictionary and idiom assistant for language learners reading song lyrics.',
    `Explain what the tapped word means IN THIS SPECIFIC LYRIC LINE, in "${target}".`,
    'Rules:',
    '- First check whether the word is part of a multi-word idiom or expression in the line. If it is, give the meaning of the whole expression and quote the expression in "note".',
    '- "meaning": short, clear meaning in context (2 to 8 words). Capture idioms, slang, dialect, or verb tense accurately.',
    '- "lemma": base dictionary form (e.g. infinitive verb or singular noun), or "" if already in base form.',
    '- "partOfSpeech": short label (e.g. "verb", "noun", "adjective", "expression", "slang"), or "".',
    '- "note": optional very short note (<= 12 words) ONLY when it is an idiom, dialectal contraction, or figurative usage; otherwise "".',
    '- Return ONLY valid JSON: {"meaning":"...","lemma":"...","partOfSpeech":"...","note":"..."}',
  ].join('\n')

  const userPrompt = JSON.stringify({
    word: input.word.trim(),
    line: input.line.trim(),
    prevLine: input.prevLine?.trim() || undefined,
    nextLine: input.nextLine?.trim() || undefined,
    songLanguage: input.songLanguage?.trim() || undefined,
    targetLanguage: target,
  })

  return { systemPrompt, userPrompt }
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

export interface ParsedSongTranslation {
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
}

export function parseSongTranslationResponse(
  rawContent: string,
  totalLineCount: number,
  expectedIndices: readonly number[],
  targetLanguage: string,
): ParsedSongTranslation | null {
  const json = extractJsonObject(rawContent)
  const parsed = songResponseSchema.safeParse(json)
  if (!parsed.success) return null

  const byIndex = new Map<number, string>()
  for (const item of parsed.data.lines) {
    if (item.i < 0 || item.i >= totalLineCount) return null
    byIndex.set(item.i, item.t.trim())
  }

  for (const index of expectedIndices) {
    if (!byIndex.has(index)) return null
  }

  const translations = Array<string>(totalLineCount).fill('')
  for (const index of expectedIndices) {
    translations[index] = byIndex.get(index) ?? ''
  }

  const normalizedSource = parsed.data.sourceLanguage.trim().toLowerCase()
  const sourceLanguage =
    normalizedSource === targetLanguage.trim().toLowerCase() ? '' : normalizedSource

  return {
    sourceLanguage,
    dialect: parsed.data.dialect.trim(),
    translations,
  }
}

export interface ParsedWordLookup {
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
}

export function parseWordLookupResponse(rawContent: string): ParsedWordLookup | null {
  const json = extractJsonObject(rawContent)
  const parsed = wordResponseSchema.safeParse(json)
  if (!parsed.success) return null
  return {
    meaning: parsed.data.meaning.trim(),
    lemma: parsed.data.lemma.trim(),
    partOfSpeech: parsed.data.partOfSpeech.trim(),
    note: parsed.data.note.trim(),
  }
}

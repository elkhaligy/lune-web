import { z } from 'zod'

export const translateSongRequestSchema = z.object({
  title: z.string().max(200).default(''),
  artist: z.string().max(200).default(''),
  targetLanguage: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .regex(/^[a-zA-Z-]+$/)
    .default('en'),
  lines: z.array(z.string().max(400)).min(1).max(300),
})

export type TranslateSongRequest = z.infer<typeof translateSongRequestSchema>

export const lookupWordRequestSchema = z.object({
  word: z.string().trim().min(1).max(80),
  line: z.string().trim().min(1).max(400),
  prevLine: z.string().max(400).optional(),
  nextLine: z.string().max(400).optional(),
  songLanguage: z.string().max(24).optional(),
  targetLanguage: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .regex(/^[a-zA-Z-]+$/)
    .default('en'),
})

export type LookupWordRequest = z.infer<typeof lookupWordRequestSchema>

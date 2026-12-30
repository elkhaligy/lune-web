import { z } from 'zod'

export const saveUserPreferencesRequestSchema = z.object({
  targetLanguage: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .regex(/^[a-zA-Z-]+$/)
    .optional(),
  spotifyClientId: z.string().trim().max(64).optional(),
})

export type SaveUserPreferencesRequest = z.infer<typeof saveUserPreferencesRequestSchema>

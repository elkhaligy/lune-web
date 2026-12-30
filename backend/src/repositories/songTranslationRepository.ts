import { and, eq } from 'drizzle-orm'
import type { Database } from './db/database.ts'
import { songTranslations } from './db/schema.ts'
import type { SaveSongTranslationRow, SongTranslationRow } from './rows/translations.ts'

export function createSongTranslationRepository(database: Database) {
  return {
    findTranslation(
      lyricsHash: string,
      targetLanguage: string,
      promptVersion: number,
    ): SongTranslationRow | null {
      const row = database.orm
        .select()
        .from(songTranslations)
        .where(
          and(
            eq(songTranslations.lyricsHash, lyricsHash),
            eq(songTranslations.targetLanguage, targetLanguage),
            eq(songTranslations.promptVersion, promptVersion),
          ),
        )
        .get()
      if (row == null) return null
      try {
        const parsed = JSON.parse(row.translationsJson) as unknown
        if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
          return null
        }
        return {
          sourceLanguage: row.sourceLanguage,
          dialect: row.dialect,
          translations: parsed,
          provider: row.provider,
          model: row.model,
        }
      } catch {
        return null
      }
    },

    saveTranslation(entry: SaveSongTranslationRow): void {
      database.orm
        .insert(songTranslations)
        .values({
          lyricsHash: entry.lyricsHash,
          targetLanguage: entry.targetLanguage,
          promptVersion: entry.promptVersion,
          sourceLanguage: entry.sourceLanguage,
          dialect: entry.dialect,
          translationsJson: JSON.stringify(entry.translations),
          provider: entry.provider,
          model: entry.model,
          createdAt: entry.createdAt,
        })
        .onConflictDoUpdate({
          target: [
            songTranslations.lyricsHash,
            songTranslations.targetLanguage,
            songTranslations.promptVersion,
          ],
          set: {
            sourceLanguage: entry.sourceLanguage,
            dialect: entry.dialect,
            translationsJson: JSON.stringify(entry.translations),
            provider: entry.provider,
            model: entry.model,
            createdAt: entry.createdAt,
          },
        })
        .run()
    },
  }
}

export type SongTranslationRepository = ReturnType<typeof createSongTranslationRepository>

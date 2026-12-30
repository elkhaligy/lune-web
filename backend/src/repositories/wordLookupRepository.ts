import { and, eq } from 'drizzle-orm'
import type { Database } from './db/database.ts'
import { wordLookups } from './db/schema.ts'
import type { SaveWordLookupRow, WordLookupRow } from './rows/translations.ts'

export function createWordLookupRepository(database: Database) {
  return {
    findLookup(
      lookupHash: string,
      targetLanguage: string,
      promptVersion: number,
    ): WordLookupRow | null {
      const row = database.orm
        .select()
        .from(wordLookups)
        .where(
          and(
            eq(wordLookups.lookupHash, lookupHash),
            eq(wordLookups.targetLanguage, targetLanguage),
            eq(wordLookups.promptVersion, promptVersion),
          ),
        )
        .get()
      if (row == null) return null
      return {
        meaning: row.meaning,
        lemma: row.lemma,
        partOfSpeech: row.partOfSpeech,
        note: row.note,
        provider: row.provider,
        model: row.model,
      }
    },

    saveLookup(entry: SaveWordLookupRow): void {
      database.orm
        .insert(wordLookups)
        .values(entry)
        .onConflictDoUpdate({
          target: [
            wordLookups.lookupHash,
            wordLookups.targetLanguage,
            wordLookups.promptVersion,
          ],
          set: {
            meaning: entry.meaning,
            lemma: entry.lemma,
            partOfSpeech: entry.partOfSpeech,
            note: entry.note,
            provider: entry.provider,
            model: entry.model,
            createdAt: entry.createdAt,
          },
        })
        .run()
    },
  }
}

export type WordLookupRepository = ReturnType<typeof createWordLookupRepository>

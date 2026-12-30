import { eq } from 'drizzle-orm'
import type { Database } from './db/database.ts'
import { userPreferences } from './db/schema.ts'
import type { SaveUserPreferencesRow, UserPreferencesRow } from './rows/auth.ts'

export function createUserPreferencesRepository(database: Database) {
  return {
    findPreferences(userId: string): UserPreferencesRow | null {
      const row = database.orm
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
        .get()
      if (row == null) return null
      return {
        userId: row.userId,
        targetLanguage: row.targetLanguage,
        spotifyClientId: row.spotifyClientId,
        updatedAt: row.updatedAt,
      }
    },

    savePreferences(entry: SaveUserPreferencesRow): void {
      database.orm
        .insert(userPreferences)
        .values(entry)
        .onConflictDoUpdate({
          target: [userPreferences.userId],
          set: {
            targetLanguage: entry.targetLanguage,
            spotifyClientId: entry.spotifyClientId,
            updatedAt: entry.updatedAt,
          },
        })
        .run()
    },
  }
}

export type UserPreferencesRepository = ReturnType<typeof createUserPreferencesRepository>

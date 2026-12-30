import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const songTranslations = sqliteTable(
  'song_translations',
  {
    lyricsHash: text('lyrics_hash').notNull(),
    targetLanguage: text('target_language').notNull(),
    promptVersion: integer('prompt_version').notNull(),
    sourceLanguage: text('source_language').notNull(),
    dialect: text('dialect').notNull(),
    /** JSON-encoded string[] aligned 1:1 with the submitted lines. */
    translationsJson: text('translations_json').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.lyricsHash, table.targetLanguage, table.promptVersion] }),
  ],
)

export const wordLookups = sqliteTable(
  'word_lookups',
  {
    lookupHash: text('lookup_hash').notNull(),
    targetLanguage: text('target_language').notNull(),
    promptVersion: integer('prompt_version').notNull(),
    meaning: text('meaning').notNull(),
    lemma: text('lemma').notNull(),
    partOfSpeech: text('part_of_speech').notNull(),
    note: text('note').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.lookupHash, table.targetLanguage, table.promptVersion] }),
  ],
)

/** Daily weighted token usage per bucket ('__global__', 'user:<id>', or hashed client IP). */
export const aiUsage = sqliteTable(
  'ai_usage',
  {
    day: text('day').notNull(),
    bucket: text('bucket').notNull(),
    weightedTokens: integer('weighted_tokens').notNull(),
    requestsCount: integer('requests_count').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.bucket] })],
)

/** Per-account synced Lune setup preferences (target language + public Spotify Client ID). */
export const userPreferences = sqliteTable('user_preferences', {
  userId: text('user_id').primaryKey(),
  targetLanguage: text('target_language').notNull().default('en'),
  spotifyClientId: text('spotify_client_id').notNull().default(''),
  updatedAt: integer('updated_at').notNull(),
})

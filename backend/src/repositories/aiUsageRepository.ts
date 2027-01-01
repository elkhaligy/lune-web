import { and, eq, sql } from 'drizzle-orm'
import type { Database } from './db/database.ts'
import { aiUsage } from './db/schema.ts'

export function createAiUsageRepository(database: Database) {
  return {
    findWeightedTokens(day: string, bucket: string): number {
      const row = database.orm
        .select({ weightedTokens: aiUsage.weightedTokens })
        .from(aiUsage)
        .where(and(eq(aiUsage.day, day), eq(aiUsage.bucket, bucket)))
        .get()
      return row?.weightedTokens ?? 0
    },

    recordUsage(day: string, bucket: string, weightedTokens: number, nowMs: number): void {
      database.orm
        .insert(aiUsage)
        .values({
          day,
          bucket,
          weightedTokens,
          requestsCount: 1,
          updatedAt: nowMs,
        })
        .onConflictDoUpdate({
          target: [aiUsage.day, aiUsage.bucket],
          set: {
            weightedTokens: sql`${aiUsage.weightedTokens} + ${weightedTokens}`,
            requestsCount: sql`${aiUsage.requestsCount} + 1`,
            updatedAt: nowMs,
          },
        })
        .run()
    },

    /** Swaps an up-front estimate for what the call really used. */
    adjustUsage(day: string, bucket: string, deltaTokens: number, nowMs: number): void {
      database.orm
        .update(aiUsage)
        .set({
          weightedTokens: sql`${aiUsage.weightedTokens} + ${deltaTokens}`,
          updatedAt: nowMs,
        })
        .where(and(eq(aiUsage.day, day), eq(aiUsage.bucket, bucket)))
        .run()
    },
  }
}

export type AiUsageRepository = ReturnType<typeof createAiUsageRepository>

export const GLOBAL_USAGE_BUCKET = '__global__'

export interface AiBudgetPolicy {
  readonly dailyTokensTotal: number
  readonly dailyTokensPerAddress: number
  readonly outputTokenWeight: number
  readonly requestTimeoutMs: number
}

export function utcDayString(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10)
}

export function computeWeightedTokens(
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number,
  outputTokenWeight: number,
): number {
  const uncachedInput = Math.max(0, inputTokens - cachedInputTokens)
  const discountedCached = Math.ceil(Math.max(0, cachedInputTokens) / 10)
  return Math.max(
    1,
    uncachedInput + discountedCached + Math.max(0, outputTokens) * outputTokenWeight,
  )
}

/** Charged before the call, so requests sent together cannot all slip under the limit. */
export function estimateWeightedTokens(
  prompt: string,
  maxOutputTokens: number,
  outputTokenWeight: number,
): number {
  return Math.ceil(prompt.length / 3) + maxOutputTokens * outputTokenWeight
}

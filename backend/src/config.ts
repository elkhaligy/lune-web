import { z } from 'zod'
import type { AuthConfig } from './repositories/rows/auth.ts'
import type { AiProviderConfig } from './repositories/rows/translations.ts'
import type { AiBudgetPolicy } from './services/common/tokenBudget.ts'

const providerJsonSchema = z.array(
  z.object({
    name: z.string().trim().min(1).max(40),
    baseUrl: z.string().trim().optional(),
    apiKey: z.string().trim().default(''),
    model: z.string().trim().min(1),
    // MartLLM price ceiling in $ per 1M tokens; a pricier call is refused and not billed.
    maxPrice: z
      .object({ prompt: z.number().positive(), completion: z.number().positive() })
      .optional(),
    // Lower thinking for reasoning models (e.g. Gemini) to answer sooner.
    reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high']).optional(),
  }),
)

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_PATH: z.string().trim().min(1).default('data/app.db'),
  WEB_ORIGIN: z.string().trim().default('http://127.0.0.1:5173'),
  BETTER_AUTH_SECRET: z.string().trim().optional(),
  BETTER_AUTH_URL: z.string().trim().optional(),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  AI_PROVIDERS_JSON: z.string().optional(),
  AI_NAME: z.string().trim().optional(),
  AI_BASE_URL: z.string().trim().optional(),
  AI_API_KEY: z.string().trim().optional(),
  AI_MODEL: z.string().trim().optional(),
  AI_DAILY_TOKENS_TOTAL: z.coerce.number().int().positive().default(2_000_000),
  AI_DAILY_TOKENS_PER_ADDRESS: z.coerce.number().int().positive().default(1_000_000),
  AI_OUTPUT_TOKEN_WEIGHT: z.coerce.number().int().min(1).max(20).default(4),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(2_000).max(120_000).default(25_000),
})

function readProviders(
  variables: NodeJS.ProcessEnv,
  read: z.infer<typeof environmentSchema>,
): AiProviderConfig[] {
  const providers: AiProviderConfig[] = []

  if (read.AI_PROVIDERS_JSON != null && read.AI_PROVIDERS_JSON.trim().length > 0) {
    const parsedJson = JSON.parse(read.AI_PROVIDERS_JSON) as unknown
    const parsed = providerJsonSchema.parse(parsedJson)
    for (const item of parsed) {
      if (!item.apiKey) continue
      providers.push({
        name: item.name,
        baseUrl: item.baseUrl || undefined,
        apiKey: item.apiKey,
        model: item.model,
        maxPrice: item.maxPrice,
        reasoningEffort: item.reasoningEffort,
      })
    }
    return providers
  }

  if (read.AI_API_KEY && read.AI_MODEL) {
    providers.push({
      name: read.AI_NAME || 'primary',
      baseUrl: read.AI_BASE_URL || undefined,
      apiKey: read.AI_API_KEY,
      model: read.AI_MODEL,
    })
  }

  // Ordered fallback chain: AI_FALLBACK_1_*, AI_FALLBACK_2_*, ... (e.g. Groq, OpenRouter, MartLLM)
  const fallbackIndices = new Set<number>()
  for (const key of Object.keys(variables)) {
    const match = /^AI_FALLBACK_(\d+)_(?:API_KEY|MODEL|BASE_URL|NAME)$/.exec(key)
    if (match != null) fallbackIndices.add(Number(match[1]))
  }

  for (const index of [...fallbackIndices].sort((a, b) => a - b)) {
    const apiKey = variables[`AI_FALLBACK_${index}_API_KEY`]?.trim() ?? ''
    const model = variables[`AI_FALLBACK_${index}_MODEL`]?.trim() ?? ''
    if (!apiKey || !model) continue
    const baseUrl = variables[`AI_FALLBACK_${index}_BASE_URL`]?.trim() || undefined
    const name = variables[`AI_FALLBACK_${index}_NAME`]?.trim() || `fallback-${index}`
    providers.push({ name, baseUrl, apiKey, model })
  }

  return providers
}

function parseOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function readAuthConfig(
  read: z.infer<typeof environmentSchema>,
  webOrigins: readonly string[],
): AuthConfig | null {
  const secret = read.BETTER_AUTH_SECRET ?? ''
  const baseUrl = read.BETTER_AUTH_URL ?? ''
  const googleClientId = read.GOOGLE_CLIENT_ID ?? ''
  const googleClientSecret = read.GOOGLE_CLIENT_SECRET ?? ''
  if (!secret || !baseUrl || !googleClientId || !googleClientSecret) {
    return null
  }
  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters long.')
  }
  return {
    secret,
    baseUrl: baseUrl.replace(/\/+$/, ''),
    googleClientId,
    googleClientSecret,
    trustedOrigins: webOrigins,
  }
}

export interface ServerConfig {
  readonly port: number
  readonly databasePath: string
  readonly webOrigins: readonly string[]
  readonly auth: AuthConfig | null
  readonly providers: readonly AiProviderConfig[]
  readonly budgetPolicy: AiBudgetPolicy
}

/** Reads and validates environment configuration. */
export function readConfig(variables: NodeJS.ProcessEnv): ServerConfig {
  const read = environmentSchema.parse(variables)
  const webOrigins = parseOrigins(read.WEB_ORIGIN)
  return {
    port: read.PORT,
    databasePath: read.DATABASE_PATH,
    webOrigins,
    auth: readAuthConfig(read, webOrigins),
    providers: readProviders(variables, read),
    budgetPolicy: {
      dailyTokensTotal: read.AI_DAILY_TOKENS_TOTAL,
      dailyTokensPerAddress: read.AI_DAILY_TOKENS_PER_ADDRESS,
      outputTokenWeight: read.AI_OUTPUT_TOKEN_WEIGHT,
      requestTimeoutMs: read.AI_REQUEST_TIMEOUT_MS,
    },
  }
}

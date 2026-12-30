import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { bearer } from 'better-auth/plugins/bearer'
import type { Database } from './db/database.ts'
import type { AuthConfig, AuthUserRow } from './rows/auth.ts'

export interface AuthRepository {
  readonly isConfigured: boolean
  handleAsync(request: Request): Promise<Response>
  findSessionUserAsync(headers: Headers): Promise<AuthUserRow | null>
}

/**
 * Accounts repository backed by better-auth (Google OAuth + HttpOnly session cookie + Bearer token).
 * Only this file may import `better-auth`.
 */
export async function createAuthRepositoryAsync(
  database: Database,
  config: AuthConfig | null,
): Promise<AuthRepository> {
  if (config == null) {
    return {
      isConfigured: false,
      handleAsync: async () =>
        new Response(
          JSON.stringify({
            code: 'AUTH_UNAVAILABLE',
            error: 'Google sign-in is not configured on the server.',
          }),
          { status: 503, headers: { 'content-type': 'application/json' } },
        ),
      findSessionUserAsync: async () => null,
    }
  }

  const auth = betterAuth({
    database: database.connection,
    secret: config.secret,
    baseURL: config.baseUrl,
    trustedOrigins: [...config.trustedOrigins],
    socialProviders: {
      google: {
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
      },
    },
    plugins: [bearer({ requireSignature: true })],
    user: { deleteUser: { enabled: true } },
    telemetry: { enabled: false },
  })

  const { runMigrations } = await getMigrations(auth.options)
  await runMigrations()

  return {
    isConfigured: true,
    handleAsync: (request: Request) => auth.handler(request),
    async findSessionUserAsync(headers: Headers): Promise<AuthUserRow | null> {
      const session = await auth.api.getSession({ headers })
      if (session == null) return null
      return {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      }
    },
  }
}

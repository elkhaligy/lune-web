import type { AuthRepository } from '../repositories/authRepository.ts'
import type { AuthUserOutput } from './outputs/auth.ts'

export function createAuthService(parts: { authRepository: AuthRepository }) {
  return {
    isConfigured: parts.authRepository.isConfigured,

    handleAuthRequestAsync(request: Request): Promise<Response> {
      return parts.authRepository.handleAsync(request)
    },

    async findSessionUserAsync(headers: Headers): Promise<AuthUserOutput | null> {
      const user = await parts.authRepository.findSessionUserAsync(headers)
      if (user == null) return null
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      }
    },
  }
}

export type AuthService = ReturnType<typeof createAuthService>

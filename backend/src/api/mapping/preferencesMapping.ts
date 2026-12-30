import type { SaveUserPreferencesInput } from '../../services/inputs/preferences.ts'
import type { AuthUserOutput } from '../../services/outputs/auth.ts'
import type { UserPreferencesOutput } from '../../services/outputs/preferences.ts'
import type { SaveUserPreferencesRequest } from '../requests/preferences.ts'
import type {
  AccountMeResponse,
  UserPreferencesResponse,
} from '../responses/preferences.ts'

export function toSaveUserPreferencesInput(
  userId: string,
  request: SaveUserPreferencesRequest,
): SaveUserPreferencesInput {
  return {
    userId,
    targetLanguage: request.targetLanguage,
    spotifyClientId: request.spotifyClientId,
  }
}

export function toUserPreferencesResponse(
  output: UserPreferencesOutput,
): UserPreferencesResponse {
  return {
    targetLanguage: output.targetLanguage,
    spotifyClientId: output.spotifyClientId,
  }
}

export function toAccountMeResponse(
  user: AuthUserOutput,
  preferences: UserPreferencesOutput,
): AccountMeResponse {
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    },
    preferences: toUserPreferencesResponse(preferences),
  }
}

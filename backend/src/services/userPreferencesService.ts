import type { UserPreferencesRepository } from '../repositories/userPreferencesRepository.ts'
import { err, ErrorCodes, ok, systemClock, type Clock, type Result } from './common/result.ts'
import type {
  GetUserPreferencesInput,
  SaveUserPreferencesInput,
} from './inputs/preferences.ts'
import type { UserPreferencesOutput } from './outputs/preferences.ts'

const DEFAULT_TARGET_LANGUAGE = 'en'
const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(?:-[a-z]{2})?$/
const SPOTIFY_CLIENT_ID_PATTERN = /^[0-9a-f]{32}$/i

export function createUserPreferencesService(parts: {
  userPreferencesRepository: UserPreferencesRepository
  clock?: Clock
}) {
  const clock = parts.clock ?? systemClock

  return {
    getPreferences(input: GetUserPreferencesInput): Result<UserPreferencesOutput> {
      const row = parts.userPreferencesRepository.findPreferences(input.userId)
      if (row == null) {
        return ok({
          targetLanguage: DEFAULT_TARGET_LANGUAGE,
          spotifyClientId: '',
        })
      }
      return ok({
        targetLanguage: row.targetLanguage || DEFAULT_TARGET_LANGUAGE,
        spotifyClientId: row.spotifyClientId,
      })
    },

    savePreferences(input: SaveUserPreferencesInput): Result<UserPreferencesOutput> {
      const existing = parts.userPreferencesRepository.findPreferences(input.userId)

      let nextLanguage = existing?.targetLanguage || DEFAULT_TARGET_LANGUAGE
      if (input.targetLanguage != null) {
        const normalized = input.targetLanguage.trim().toLowerCase()
        if (!LANGUAGE_CODE_PATTERN.test(normalized)) {
          return err(ErrorCodes.invalidRequest, 'Unsupported target language code.')
        }
        nextLanguage = normalized
      }

      let nextSpotifyClientId = existing?.spotifyClientId ?? ''
      if (input.spotifyClientId != null) {
        const trimmed = input.spotifyClientId.trim()
        if (trimmed.length > 0 && !SPOTIFY_CLIENT_ID_PATTERN.test(trimmed)) {
          return err(
            ErrorCodes.invalidRequest,
            'Spotify Client ID must be a 32-character hexadecimal key.',
          )
        }
        nextSpotifyClientId = trimmed
      }

      parts.userPreferencesRepository.savePreferences({
        userId: input.userId,
        targetLanguage: nextLanguage,
        spotifyClientId: nextSpotifyClientId,
        updatedAt: clock.nowMs(),
      })

      return ok({
        targetLanguage: nextLanguage,
        spotifyClientId: nextSpotifyClientId,
      })
    },
  }
}

export type UserPreferencesService = ReturnType<typeof createUserPreferencesService>

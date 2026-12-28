import { create } from 'zustand'
import { startTimeout } from '@/devices/clockDevice'
import {
  clearOAuthCallbackParams,
  computeCodeChallenge,
  copyToClipboard,
  generateCodeVerifier,
  getRedirectUri,
  isLocalhostOrigin,
  readOAuthCallbackParams,
  redirectFromLocalhostToLoopback,
  redirectTo,
} from '@/devices/oauthDevice'
import type { AuthMode } from '@/models/auth'
import {
  clearSession,
  consumePendingPkce,
  findAuthMode,
  findSavedClientId,
  findSession,
  saveAuthMode,
  saveClientId,
  savePendingPkce,
} from '@/repositories/authRepository'
import { completeSpotifyLogin } from '@/repositories/spotifyRepository'
import { buildSpotifyAuthorizeUrl, validateClientId } from '@/services/spotifyAuthService'

export type AuthStatus = 'booting' | 'setup' | 'authenticating' | 'connected'

interface AuthState {
  screenData: {
    redirectUri: string
    isLocalhost: boolean
    mode: AuthMode | null
  }
  formInput: {
    clientId: string
  }
  uiState: {
    status: AuthStatus
    error: string | null
    copiedRedirect: boolean
  }
  open: () => Promise<void>
  setClientId: (clientId: string) => void
  copyRedirectUri: () => Promise<void>
  connectSpotify: () => Promise<void>
  startDemo: () => void
  disconnect: () => void
}

let stopCopyTimer: (() => void) | null = null

export const authBloc = create<AuthState>((set, get) => ({
  screenData: {
    redirectUri: '',
    isLocalhost: false,
    mode: null,
  },
  formInput: {
    clientId: '',
  },
  uiState: {
    status: 'booting',
    error: null,
    copiedRedirect: false,
  },

  async open() {
    if (redirectFromLocalhostToLoopback()) return
    const redirectUri = getRedirectUri()
    const isLocalhost = isLocalhostOrigin()
    const savedClientId = findSavedClientId()

    set({
      screenData: { redirectUri, isLocalhost, mode: null },
      formInput: { clientId: savedClientId },
    })

    const callback = readOAuthCallbackParams()
    if (callback.error) {
      clearOAuthCallbackParams()
      set({
        uiState: {
          status: 'setup',
          error:
            callback.error === 'access_denied'
              ? 'Spotify sign-in was cancelled.'
              : `Spotify returned an error: ${callback.error}`,
          copiedRedirect: false,
        },
      })
      return
    }

    if (callback.code) {
      const pending = consumePendingPkce()
      clearOAuthCallbackParams()
      if (!pending) {
        set({
          uiState: {
            status: 'setup',
            error: 'Sign-in session expired before returning from Spotify. Please try again.',
            copiedRedirect: false,
          },
        })
        return
      }
      set({
        uiState: { status: 'authenticating', error: null, copiedRedirect: false },
      })
      const result = await completeSpotifyLogin({
        clientId: pending.clientId,
        code: callback.code,
        codeVerifier: pending.verifier,
        redirectUri,
      })
      if (!result.ok) {
        set({
          uiState: {
            status: 'setup',
            error: result.failure.message,
            copiedRedirect: false,
          },
        })
        return
      }
      set((state) => ({
        screenData: { ...state.screenData, mode: 'spotify' },
        uiState: { status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }

    const mode = findAuthMode()
    const session = findSession()
    if (mode === 'demo') {
      set((state) => ({
        screenData: { ...state.screenData, mode: 'demo' },
        uiState: { status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }
    if (session) {
      set((state) => ({
        screenData: { ...state.screenData, mode: 'spotify' },
        uiState: { status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }

    set({
      uiState: { status: 'setup', error: null, copiedRedirect: false },
    })
  },

  setClientId(clientId: string) {
    saveClientId(clientId)
    set((state) => ({
      formInput: { clientId },
      uiState: { ...state.uiState, error: null },
    }))
  },

  async copyRedirectUri() {
    const uri = get().screenData.redirectUri
    const copied = await copyToClipboard(uri)
    if (!copied) return
    stopCopyTimer?.()
    set((state) => ({
      uiState: { ...state.uiState, copiedRedirect: true },
    }))
    stopCopyTimer = startTimeout(1800, () => {
      set((state) => ({
        uiState: { ...state.uiState, copiedRedirect: false },
      }))
    })
  },

  async connectSpotify() {
    const { clientId } = get().formInput
    const validationError = validateClientId(clientId)
    if (validationError) {
      set((state) => ({
        uiState: { ...state.uiState, error: validationError },
      }))
      return
    }

    const trimmed = clientId.trim()
    saveClientId(trimmed)
    set((state) => ({
      uiState: { ...state.uiState, status: 'authenticating', error: null },
    }))

    const verifier = generateCodeVerifier()
    const challenge = await computeCodeChallenge(verifier)
    savePendingPkce(trimmed, verifier)

    const url = buildSpotifyAuthorizeUrl({
      clientId: trimmed,
      redirectUri: get().screenData.redirectUri,
      codeChallenge: challenge,
    })
    redirectTo(url)
  },

  startDemo() {
    saveAuthMode('demo')
    set((state) => ({
      screenData: { ...state.screenData, mode: 'demo' },
      uiState: { status: 'connected', error: null, copiedRedirect: false },
    }))
  },

  disconnect() {
    clearSession()
    set((state) => ({
      screenData: { ...state.screenData, mode: null },
      uiState: { status: 'setup', error: null, copiedRedirect: false },
    }))
  },
}))

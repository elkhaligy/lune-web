import { create } from 'zustand'
import { startTimeout } from '@/devices/clockDevice'
import { prefersReducedMotion, watchReducedMotion } from '@/devices/motionDevice'
import {
  clearOAuthCallbackParams,
  computeCodeChallenge,
  copyToClipboard,
  generateCodeVerifier,
  getAppOriginUrl,
  getRedirectUri,
  isLocalhostOrigin,
  readFromClipboard,
  readOAuthCallbackParams,
  redirectFromLocalhostToLoopback,
  redirectTo,
} from '@/devices/oauthDevice'
import type { AccountUser, AuthMode, OnboardingStage } from '@/models/auth'
import {
  clearSession,
  consumePendingPkce,
  findAccountMe,
  findAiEnabled,
  findAuthMode,
  findGoogleAuthAvailable,
  findSavedClientId,
  findSession,
  findTargetLanguage,
  hasAccountBackend,
  hasSeenBootIntro,
  markBootIntroSeen,
  requestGoogleSignInUrl,
  saveAccountPreferences,
  saveAiEnabled,
  saveAuthMode,
  saveClientId,
  savePendingPkce,
  saveTargetLanguage,
  signOutAccount,
} from '@/repositories/authRepository'
import { completeSpotifyLogin } from '@/repositories/spotifyRepository'
import {
  buildSpotifyAuthorizeUrl,
  isValidClientId,
  validateClientId,
} from '@/services/spotifyAuthService'

export type AuthStatus = 'booting' | 'setup' | 'authenticating' | 'connected'

interface AuthState {
  screenData: {
    redirectUri: string
    isLocalhost: boolean
    mode: AuthMode | null
    accountUser: AccountUser | null
    targetLanguage: string
    aiEnabled: boolean
    canUseAi: boolean
    googleAuthAvailable: boolean
  }
  formInput: {
    clientId: string
  }
  uiState: {
    status: AuthStatus
    showBootCurtain: boolean
    onboardingStage: OnboardingStage
    isEditingSpotifyKey: boolean
    isGoogleSigningIn: boolean
    error: string | null
    copiedRedirect: boolean
    isClientIdValid: boolean
    reducedMotion: boolean
  }
  open: () => Promise<void>
  finishBootCurtain: () => void
  signInWithGoogle: () => Promise<void>
  continueWithoutAccount: () => void
  backToWelcome: () => void
  startEditingSpotifyKey: () => void
  cancelEditingSpotifyKey: () => void
  setTargetLanguage: (language: string) => void
  signOutGoogleAccount: () => Promise<void>
  setAiEnabled: (enabled: boolean) => void
  setClientId: (clientId: string) => void
  pasteClientId: () => Promise<boolean>
  copyRedirectUri: () => Promise<void>
  connectSpotify: () => Promise<void>
  startDemo: () => void
  disconnect: () => void
}

let stopCopyTimer: (() => void) | null = null
let stopMotionWatch: (() => void) | null = null

export const authBloc = create<AuthState>((set, get) => ({
  screenData: {
    redirectUri: '',
    isLocalhost: false,
    mode: null,
    accountUser: null,
    targetLanguage: 'en',
    aiEnabled: findAiEnabled(),
    canUseAi: hasAccountBackend(),
    googleAuthAvailable: false,
  },
  formInput: {
    clientId: '',
  },
  uiState: {
    status: 'booting',
    showBootCurtain: true,
    onboardingStage: 'welcome',
    isEditingSpotifyKey: true,
    isGoogleSigningIn: false,
    error: null,
    copiedRedirect: false,
    isClientIdValid: false,
    reducedMotion: false,
  },

  async open() {
    if (redirectFromLocalhostToLoopback()) return
    const redirectUri = getRedirectUri()
    const isLocalhost = isLocalhostOrigin()
    const savedClientId = findSavedClientId()
    const savedTargetLanguage = findTargetLanguage()
    const reducedMotion = prefersReducedMotion()
    const validSaved = isValidClientId(savedClientId)
    const callbackPreview = readOAuthCallbackParams()
    const shouldShowBootCurtain =
      !reducedMotion && !hasSeenBootIntro() && !callbackPreview.code && !callbackPreview.error

    stopMotionWatch?.()
    stopMotionWatch = watchReducedMotion((nextReduced) => {
      set((state) => ({
        uiState: {
          ...state.uiState,
          reducedMotion: nextReduced,
          ...(nextReduced ? { showBootCurtain: false } : {}),
        },
      }))
    })

    set((state) => ({
      screenData: {
        ...state.screenData,
        redirectUri,
        isLocalhost,
        mode: null,
        targetLanguage: savedTargetLanguage,
      },
      formInput: { clientId: savedClientId },
      uiState: {
        ...state.uiState,
        showBootCurtain: shouldShowBootCurtain,
        isClientIdValid: validSaved,
        isEditingSpotifyKey: !validSaved,
        reducedMotion,
      },
    }))

    // Sync Google account session & preferences in the background when backend is configured.
    const syncAccountFromBackend = async (): Promise<{
      user: AccountUser | null
      clientId: string
      targetLanguage: string
      googleAvailable: boolean
    }> => {
      if (!hasAccountBackend()) {
        return {
          user: null,
          clientId: savedClientId,
          targetLanguage: savedTargetLanguage,
          googleAvailable: false,
        }
      }
      const [meResult, googleAvailable] = await Promise.all([
        findAccountMe(),
        findGoogleAuthAvailable(),
      ])
      if (meResult.ok && meResult.data) {
        const { user, preferences } = meResult.data
        const resolvedLanguage = preferences.targetLanguage || savedTargetLanguage
        const resolvedClientId = preferences.spotifyClientId || savedClientId
        saveTargetLanguage(resolvedLanguage)
        if (resolvedClientId) saveClientId(resolvedClientId)
        return {
          user,
          clientId: resolvedClientId,
          targetLanguage: resolvedLanguage,
          googleAvailable: true,
        }
      }
      return {
        user: null,
        clientId: savedClientId,
        targetLanguage: savedTargetLanguage,
        googleAvailable,
      }
    }

    const callback = readOAuthCallbackParams()
    if (callback.error) {
      clearOAuthCallbackParams()
      const synced = await syncAccountFromBackend()
      const hasValidKey = isValidClientId(synced.clientId)
      set((state) => ({
        screenData: {
          ...state.screenData,
          accountUser: synced.user,
          targetLanguage: synced.targetLanguage,
          googleAuthAvailable: synced.googleAvailable,
        },
        formInput: { clientId: synced.clientId },
        uiState: {
          ...state.uiState,
          status: 'setup',
          onboardingStage: 'spotify',
          isClientIdValid: hasValidKey,
          isEditingSpotifyKey: !hasValidKey,
          error:
            callback.error === 'access_denied'
              ? 'Spotify sign-in was cancelled.'
              : `Spotify returned an error: ${callback.error}`,
          copiedRedirect: false,
        },
      }))
      return
    }

    if (callback.code) {
      const pending = consumePendingPkce()
      clearOAuthCallbackParams()
      if (!pending) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            status: 'setup',
            onboardingStage: 'spotify',
            error: 'Sign-in session expired before returning from Spotify. Please try again.',
            copiedRedirect: false,
          },
        }))
        return
      }
      set((state) => ({
        uiState: {
          ...state.uiState,
          status: 'authenticating',
          error: null,
          copiedRedirect: false,
        },
      }))
      const result = await completeSpotifyLogin({
        clientId: pending.clientId,
        code: callback.code,
        codeVerifier: pending.verifier,
        redirectUri,
      })
      if (!result.ok) {
        set((state) => ({
          uiState: {
            ...state.uiState,
            status: 'setup',
            onboardingStage: 'spotify',
            error: result.failure.message,
            copiedRedirect: false,
          },
        }))
        return
      }
      const synced = await syncAccountFromBackend()
      set((state) => ({
        screenData: {
          ...state.screenData,
          mode: 'spotify',
          accountUser: synced.user,
          targetLanguage: synced.targetLanguage,
          googleAuthAvailable: synced.googleAvailable,
        },
        uiState: { ...state.uiState, status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }

    const mode = findAuthMode()
    const session = findSession()
    if (mode === 'demo') {
      void syncAccountFromBackend().then((synced) => {
        set((state) => ({
          screenData: {
            ...state.screenData,
            accountUser: synced.user,
            targetLanguage: synced.targetLanguage,
            googleAuthAvailable: synced.googleAvailable,
          },
        }))
      })
      set((state) => ({
        screenData: { ...state.screenData, mode: 'demo' },
        uiState: { ...state.uiState, status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }
    if (session) {
      void syncAccountFromBackend().then((synced) => {
        set((state) => ({
          screenData: {
            ...state.screenData,
            accountUser: synced.user,
            targetLanguage: synced.targetLanguage,
            googleAuthAvailable: synced.googleAvailable,
          },
        }))
      })
      set((state) => ({
        screenData: { ...state.screenData, mode: 'spotify' },
        uiState: { ...state.uiState, status: 'connected', error: null, copiedRedirect: false },
      }))
      return
    }

    const synced = await syncAccountFromBackend()
    const hasValidKey = isValidClientId(synced.clientId)
    set((state) => ({
      screenData: {
        ...state.screenData,
        accountUser: synced.user,
        targetLanguage: synced.targetLanguage,
        googleAuthAvailable: synced.googleAvailable,
      },
      formInput: { clientId: synced.clientId },
      uiState: {
        ...state.uiState,
        status: 'setup',
        onboardingStage: synced.user ? 'spotify' : 'welcome',
        isClientIdValid: hasValidKey,
        isEditingSpotifyKey: !hasValidKey,
        error: null,
        copiedRedirect: false,
      },
    }))
  },

  finishBootCurtain() {
    markBootIntroSeen()
    set((state) => ({
      uiState: { ...state.uiState, showBootCurtain: false },
    }))
  },

  async signInWithGoogle() {
    if (!hasAccountBackend()) {
      set((state) => ({
        uiState: {
          ...state.uiState,
          error:
            'Google sign-in needs the Lune backend. Use "Continue without an account" to connect Spotify directly.',
        },
      }))
      return
    }

    set((state) => ({
      uiState: { ...state.uiState, isGoogleSigningIn: true, error: null },
    }))

    const result = await requestGoogleSignInUrl(getAppOriginUrl())
    if (!result.ok) {
      set((state) => ({
        uiState: {
          ...state.uiState,
          isGoogleSigningIn: false,
          error: result.failure.message,
        },
      }))
      return
    }

    redirectTo(result.data)
  },

  continueWithoutAccount() {
    const hasValidKey = isValidClientId(get().formInput.clientId)
    set((state) => ({
      uiState: {
        ...state.uiState,
        onboardingStage: 'spotify',
        isEditingSpotifyKey: !hasValidKey,
        error: null,
      },
    }))
  },

  backToWelcome() {
    set((state) => ({
      uiState: {
        ...state.uiState,
        onboardingStage: 'welcome',
        error: null,
      },
    }))
  },

  startEditingSpotifyKey() {
    set((state) => ({
      uiState: {
        ...state.uiState,
        isEditingSpotifyKey: true,
        error: null,
      },
    }))
  },

  cancelEditingSpotifyKey() {
    if (!get().uiState.isClientIdValid) return
    set((state) => ({
      uiState: {
        ...state.uiState,
        isEditingSpotifyKey: false,
        error: null,
      },
    }))
  },

  setTargetLanguage(language: string) {
    const normalized = language.trim().toLowerCase() || 'en'
    saveTargetLanguage(normalized)
    set((state) => ({
      screenData: { ...state.screenData, targetLanguage: normalized },
    }))
    if (get().screenData.accountUser) {
      void saveAccountPreferences({ targetLanguage: normalized })
    }
  },

  setAiEnabled(enabled: boolean) {
    saveAiEnabled(enabled)
    set((state) => ({
      screenData: { ...state.screenData, aiEnabled: enabled },
    }))
  },

  async signOutGoogleAccount() {
    await signOutAccount()
    set((state) => ({
      screenData: { ...state.screenData, accountUser: null },
      uiState: {
        ...state.uiState,
        onboardingStage: 'welcome',
        error: null,
      },
    }))
  },

  setClientId(clientId: string) {
    const trimmed = clientId.trim()
    const valid = isValidClientId(trimmed)
    saveClientId(trimmed)
    set((state) => ({
      formInput: { clientId },
      uiState: {
        ...state.uiState,
        error: null,
        isClientIdValid: valid,
        // Auto-advance from 2A (3-step setup) -> 2B (Ready, full moon) once valid.
        isEditingSpotifyKey: valid ? false : state.uiState.isEditingSpotifyKey,
      },
    }))
    if (valid && get().screenData.accountUser) {
      void saveAccountPreferences({ spotifyClientId: trimmed })
    }
  },

  async pasteClientId() {
    const pasted = await readFromClipboard()
    if (!pasted) return false
    get().setClientId(pasted)
    return true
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
        uiState: {
          ...state.uiState,
          isEditingSpotifyKey: true,
          error: validationError,
        },
      }))
      return
    }

    const trimmed = clientId.trim()
    saveClientId(trimmed)
    if (get().screenData.accountUser) {
      void saveAccountPreferences({ spotifyClientId: trimmed })
    }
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
      uiState: { ...state.uiState, status: 'connected', error: null, copiedRedirect: false },
    }))
  },

  disconnect() {
    clearSession()
    const hasValidKey = isValidClientId(get().formInput.clientId)
    set((state) => ({
      screenData: { ...state.screenData, mode: null },
      uiState: {
        ...state.uiState,
        status: 'setup',
        onboardingStage: state.screenData.accountUser ? 'spotify' : 'welcome',
        isEditingSpotifyKey: !hasValidKey,
        error: null,
        copiedRedirect: false,
      },
    }))
  },
}))

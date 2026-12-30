import { type PointerEvent, useState } from 'react'
import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { FloatingWordChips } from '@/components/FloatingWordChips'
import { LiquidBackground } from '@/components/LiquidBackground'
import { LunarHorizon } from '@/components/LunarHorizon'
import { SpotifySetupCard } from '@/components/SpotifySetupCard'
import { DEFAULT_PALETTE } from '@/models/track'

const WELCOME_MOON_PHASE = 0.4
const SETUP_MOON_PHASE = 0.68
const FULL_MOON_PHASE = 0.95

/** Type 1 screen for Google sign-in and Spotify PKCE onboarding. */
export function SetupScreen() {
  const {
    screenData,
    formInput,
    uiState,
    signInWithGoogle,
    continueWithoutAccount,
    backToWelcome,
    startEditingSpotifyKey,
    cancelEditingSpotifyKey,
    setTargetLanguage,
    signOutGoogleAccount,
    setClientId,
    pasteClientId,
    copyRedirectUri,
    connectSpotify,
    startDemo,
  } = useStore(authBloc)

  const [pointer, setPointer] = useState({ x: 0, y: 0 })

  const isWelcome = uiState.onboardingStage === 'welcome'
  const isSpotifyReady = !isWelcome && uiState.isClientIdValid && !uiState.isEditingSpotifyKey
  const isFirstTimeSpotify = !isWelcome && !isSpotifyReady

  const keyProgress = Math.min(1, formInput.clientId.trim().length / 32)
  const targetPhase = isWelcome
    ? WELCOME_MOON_PHASE
    : isSpotifyReady
      ? FULL_MOON_PHASE
      : SETUP_MOON_PHASE + keyProgress * 0.24

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (uiState.reducedMotion || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1
    setPointer({ x: nx, y: ny })
  }

  const handlePointerLeave = () => {
    setPointer({ x: 0, y: 0 })
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        animation: uiState.reducedMotion
          ? 'none'
          : 'lune-page-enter 480ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
      }}
      className="lune-animated relative h-full w-full overflow-hidden"
    >
      <LiquidBackground palette={DEFAULT_PALETTE} reducedMotion={uiState.reducedMotion} />
      <LunarHorizon
        targetPhase={targetPhase}
        compact={isFirstTimeSpotify}
        pointer={pointer}
        reducedMotion={uiState.reducedMotion}
      />
      <FloatingWordChips
        hidden={!isWelcome}
        pointer={pointer}
        reducedMotion={uiState.reducedMotion}
      />
      <SpotifySetupCard
        onboardingStage={uiState.onboardingStage}
        isEditingSpotifyKey={uiState.isEditingSpotifyKey}
        accountUser={screenData.accountUser}
        targetLanguage={screenData.targetLanguage}
        clientId={formInput.clientId}
        isClientIdValid={uiState.isClientIdValid}
        redirectUri={screenData.redirectUri}
        isLocalhost={screenData.isLocalhost}
        isGoogleSigningIn={uiState.isGoogleSigningIn}
        isAuthenticating={uiState.status === 'authenticating'}
        copiedRedirect={uiState.copiedRedirect}
        error={uiState.error}
        reducedMotion={uiState.reducedMotion}
        onGoogleSignIn={() => void signInWithGoogle()}
        onContinueWithoutAccount={continueWithoutAccount}
        onBackToWelcome={backToWelcome}
        onStartEditingSpotifyKey={startEditingSpotifyKey}
        onCancelEditingSpotifyKey={cancelEditingSpotifyKey}
        onTargetLanguageChange={setTargetLanguage}
        onSignOutGoogle={() => void signOutGoogleAccount()}
        onClientIdChange={setClientId}
        onPasteClientId={pasteClientId}
        onCopyRedirect={() => void copyRedirectUri()}
        onSubmit={() => void connectSpotify()}
        onStartDemo={startDemo}
      />
    </div>
  )
}

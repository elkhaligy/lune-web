import { useState } from 'react'
import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { FloatingWordChips } from '@/components/FloatingWordChips'
import { LiquidBackground } from '@/components/LiquidBackground'
import { LunarHorizon } from '@/components/LunarHorizon'
import { SpotifySetupCard } from '@/components/SpotifySetupCard'
import { DEFAULT_PALETTE } from '@/models/track'

const BASE_MOON_PHASE = 0.42
const FULL_MOON_PHASE = 0.96

/** Type 1 screen for Spotify Developer PKCE OAuth setup. */
export function SetupScreen() {
  const {
    screenData,
    formInput,
    uiState,
    setClientId,
    pasteClientId,
    copyRedirectUri,
    connectSpotify,
    startDemo,
  } = useStore(authBloc)

  const [isGuideOpen, setIsGuideOpen] = useState(false)

  const keyProgress = Math.min(1, formInput.clientId.trim().length / 32)
  const targetPhase = uiState.isClientIdValid
    ? FULL_MOON_PHASE
    : BASE_MOON_PHASE + keyProgress * 0.42

  return (
    <div className="relative h-full w-full overflow-hidden">
      <LiquidBackground palette={DEFAULT_PALETTE} reducedMotion={uiState.reducedMotion} />
      <LunarHorizon targetPhase={targetPhase} reducedMotion={uiState.reducedMotion} />
      <FloatingWordChips
        tuckLowerMobile={isGuideOpen}
        reducedMotion={uiState.reducedMotion}
      />
      <SpotifySetupCard
        clientId={formInput.clientId}
        isClientIdValid={uiState.isClientIdValid}
        redirectUri={screenData.redirectUri}
        isLocalhost={screenData.isLocalhost}
        isAuthenticating={uiState.status === 'authenticating'}
        copiedRedirect={uiState.copiedRedirect}
        error={uiState.error}
        isGuideOpen={isGuideOpen}
        reducedMotion={uiState.reducedMotion}
        onClientIdChange={setClientId}
        onPasteClientId={pasteClientId}
        onCopyRedirect={() => void copyRedirectUri()}
        onToggleGuide={() => setIsGuideOpen((open) => !open)}
        onSubmit={() => void connectSpotify()}
        onStartDemo={startDemo}
      />
    </div>
  )
}

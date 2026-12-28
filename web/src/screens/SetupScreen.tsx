import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { LiquidBackground } from '@/components/LiquidBackground'
import { SpotifySetupCard } from '@/components/SpotifySetupCard'
import { DEFAULT_PALETTE } from '@/models/track'

/** Type 1 screen for Spotify Developer PKCE OAuth setup. */
export function SetupScreen() {
  const { screenData, formInput, uiState, setClientId, copyRedirectUri, connectSpotify, startDemo } =
    useStore(authBloc)

  return (
    <div className="relative h-full w-full overflow-hidden">
      <LiquidBackground palette={DEFAULT_PALETTE} reducedMotion={false} />
      <SpotifySetupCard
        clientId={formInput.clientId}
        redirectUri={screenData.redirectUri}
        isLocalhost={screenData.isLocalhost}
        isAuthenticating={uiState.status === 'authenticating'}
        copiedRedirect={uiState.copiedRedirect}
        error={uiState.error}
        onClientIdChange={setClientId}
        onCopyRedirect={() => void copyRedirectUri()}
        onSubmit={() => void connectSpotify()}
        onStartDemo={startDemo}
      />
    </div>
  )
}

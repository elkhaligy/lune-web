import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { LunarBootLoader } from '@/components/LunarBootLoader'
import { PlayerScreen } from '@/screens/PlayerScreen'
import { SetupScreen } from '@/screens/SetupScreen'

export function App() {
  const status = useStore(authBloc, (state) => state.uiState.status)
  const showBootCurtain = useStore(authBloc, (state) => state.uiState.showBootCurtain)
  const reducedMotion = useStore(authBloc, (state) => state.uiState.reducedMotion)
  const finishBootCurtain = useStore(authBloc, (state) => state.finishBootCurtain)

  const isBooting = status === 'booting'
  const showOverlay = isBooting || showBootCurtain

  return (
    <>
      {!isBooting && (status === 'connected' ? <PlayerScreen /> : <SetupScreen />)}
      {showOverlay && (
        <LunarBootLoader
          ready={!isBooting}
          reducedMotion={reducedMotion}
          onDone={finishBootCurtain}
        />
      )}
    </>
  )
}

import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { EclipseMark } from '@/components/BrandMark'
import { PlayerScreen } from '@/screens/PlayerScreen'
import { SetupScreen } from '@/screens/SetupScreen'

export function App() {
  const status = useStore(authBloc, (state) => state.uiState.status)

  if (status === 'booting') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0B0716]">
        <EclipseMark size={48} />
      </div>
    )
  }

  if (status === 'connected') {
    return <PlayerScreen />
  }

  return <SetupScreen />
}

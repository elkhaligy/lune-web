import { authBloc } from '@/blocs/authBloc'
import { wordsBloc } from '@/blocs/wordsBloc'

/** Opens the app-wide blocs before the first screen renders. */
export function startBlocs(): void {
  void authBloc.getState().open()
  wordsBloc.getState().open()
}

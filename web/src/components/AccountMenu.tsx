import { useEffect, useRef } from 'react'
import { LogOut, Music2 } from 'lucide-react'
import { AccountAvatar } from '@/components/AccountAvatar'
import { AiSwitch } from '@/components/AiSwitch'
import { SpotifySafety } from '@/components/SpotifySafety'
import { TARGET_LANGUAGES, type AccountUser, type AuthMode } from '@/models/auth'

interface AccountMenuProps {
  user: AccountUser | null
  mode: AuthMode | null
  targetLanguage: string
  canSignIn: boolean
  canUseAi: boolean
  aiEnabled: boolean
  onAiChange: (enabled: boolean) => void
  isSigningIn: boolean
  error: string | null
  reducedMotion: boolean
  onLanguageChange: (language: string) => void
  onSignIn: () => void
  onSignOut: () => void
  onDisconnect: () => void
  onClose: () => void
}

const ROW_CLASS =
  'flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white'

/** Settings popover under the account button: who you are, language and connections. */
export function AccountMenu({
  user,
  mode,
  targetLanguage,
  canSignIn,
  canUseAi,
  aiEnabled,
  onAiChange,
  isSigningIn,
  error,
  reducedMotion,
  onLanguageChange,
  onSignIn,
  onSignOut,
  onDisconnect,
  onClose,
}: AccountMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => panelRef.current?.focus(), [])

  return (
    <div className="fixed inset-0 z-40" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Account and settings"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
        className="lune-animated absolute top-[76px] right-4 max-h-[calc(100dvh-88px)] w-[min(290px,calc(100vw-32px))] overflow-y-auto origin-top-right rounded-[22px] bg-[#171026]/95 p-3 text-white shadow-[0_24px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/12 outline-none backdrop-blur-2xl lg:top-[60px] lg:right-8"
        style={{
          animation: reducedMotion
            ? 'none'
            : 'lune-popover-in 240ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
        }}
      >
        <div className="flex items-center gap-3 px-2.5 py-2">
          <AccountAvatar user={user} sizeClass="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{user ? user.name : 'Not signed in'}</p>
            <p className="truncate text-xs text-white/55">
              {user ? user.email : 'Settings stay on this device'}
            </p>
          </div>
        </div>

        {!user && canSignIn && (
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onSignIn}
            className="mt-1 h-11 w-full cursor-pointer rounded-full bg-white text-sm font-bold text-[#1A1030] disabled:opacity-60"
          >
            {isSigningIn ? 'Opening Google…' : 'Sign in with Google'}
          </button>
        )}
        {error && (
          <p role="alert" className="mt-2 px-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="mt-2 border-t border-white/10 pt-2">
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-white/50 uppercase">
            Translate lyrics into
          </p>
          <div className="grid grid-cols-3 gap-1.5 px-1">
            {TARGET_LANGUAGES.map((option) => (
              <button
                key={option.code}
                type="button"
                aria-pressed={option.code === targetLanguage}
                onClick={() => onLanguageChange(option.code)}
                className={`h-9 cursor-pointer rounded-full text-xs font-semibold transition-colors ${
                  option.code === targetLanguage
                    ? 'bg-white text-[#1A1030]'
                    : 'bg-white/8 text-white/80 hover:bg-white/16'
                }`}
              >
                {option.name}
              </button>
            ))}
          </div>
        </div>

        {canUseAi && (
          <div className="mt-3">
            <AiSwitch enabled={aiEnabled} reducedMotion={reducedMotion} onChange={onAiChange} />
          </div>
        )}

        {mode === 'spotify' && (
          <SpotifySafety reducedMotion={reducedMotion} className="mt-3" />
        )}

        <div className="mt-2 border-t border-white/10 pt-2">
          <button type="button" onClick={onDisconnect} className={ROW_CLASS}>
            <Music2 className="h-4 w-4" />
            {mode === 'demo' ? 'Connect Spotify' : 'Disconnect Spotify'}
          </button>
          {user && (
            <button type="button" onClick={onSignOut} className={ROW_CLASS}>
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

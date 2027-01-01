import { type FormEvent, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  Copy,
  LogOut,
  Play,
} from 'lucide-react'
import { Magnetic } from '@/components/Magnetic'
import {
  TARGET_LANGUAGES,
  type AccountUser,
  type OnboardingStage,
} from '@/models/auth'
import { SpotifySafety } from '@/components/SpotifySafety'
import { APP_MOTION } from '@/theme/tokens'

const SPOTIFY_DASHBOARD_URL = 'https://developer.spotify.com/dashboard'
const DESKTOP_RELEASES_URL = 'https://github.com/elkhaligy/lune/releases/latest'

interface SpotifySetupCardProps {
  onboardingStage: OnboardingStage
  isEditingSpotifyKey: boolean
  accountUser: AccountUser | null
  targetLanguage: string
  clientId: string
  isClientIdValid: boolean
  redirectUri: string
  isLocalhost: boolean
  isGoogleSigningIn: boolean
  isAuthenticating: boolean
  copiedRedirect: boolean
  error: string | null
  reducedMotion: boolean
  onGoogleSignIn: () => void
  onContinueWithoutAccount: () => void
  onBackToWelcome: () => void
  onStartEditingSpotifyKey: () => void
  onCancelEditingSpotifyKey: () => void
  onTargetLanguageChange: (language: string) => void
  onSignOutGoogle: () => void
  onClientIdChange: (value: string) => void
  onPasteClientId: () => Promise<boolean>
  onCopyRedirect: () => void
  onSubmit: () => void
  onStartDemo: () => void
}

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
      />
    </svg>
  )
}

function firstNameOf(user: AccountUser | null): string {
  if (!user?.name) return ''
  return user.name.trim().split(/\s+/)[0] ?? ''
}

/**
 * Clean 2-stage Lune onboarding inspired by Jeraan's Clean Page restraint:
 * - Stage 1 (Welcome): minimal copy, Google sign-in + instant Demo + guest path.
 * - Stage 2A (First-time Spotify): all 3 setup steps upfront with live checkmarks.
 * - Stage 2B (Returning / key ready): steps vanish, full 3D moon, 1-tap Connect.
 */
export function SpotifySetupCard({
  onboardingStage,
  isEditingSpotifyKey,
  accountUser,
  targetLanguage,
  clientId,
  isClientIdValid,
  redirectUri,
  isLocalhost,
  isGoogleSigningIn,
  isAuthenticating,
  copiedRedirect,
  error,
  reducedMotion,
  onGoogleSignIn,
  onContinueWithoutAccount,
  onBackToWelcome,
  onStartEditingSpotifyKey,
  onCancelEditingSpotifyKey,
  onTargetLanguageChange,
  onSignOutGoogle,
  onClientIdChange,
  onPasteClientId,
  onCopyRedirect,
  onSubmit,
  onStartDemo,
}: SpotifySetupCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [openedDashboard, setOpenedDashboard] = useState(false)
  const [hasCopiedUri, setHasCopiedUri] = useState(false)
  const [isLanguageMenuOpen, setIsLanguageMenuOpen] = useState(false)
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)

  const displayRedirectUri = redirectUri || 'http://127.0.0.1:5173/callback'
  const shortRedirectUri = displayRedirectUri.replace(/^https?:\/\//, '')
  const trimmedLength = clientId.trim().length
  const activeLanguage =
    TARGET_LANGUAGES.find((item) => item.code === targetLanguage) ?? TARGET_LANGUAGES[0]
  const isSpotifyReadyView =
    onboardingStage === 'spotify' && isClientIdValid && !isEditingSpotifyKey
  const firstName = firstNameOf(accountUser)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  const handlePasteClick = async () => {
    const pasted = await onPasteClientId()
    if (!pasted) {
      inputRef.current?.focus()
    }
  }

  const handleCopyClick = () => {
    setHasCopiedUri(true)
    onCopyRedirect()
  }

  const handleBack = () => {
    if (onboardingStage === 'spotify' && isEditingSpotifyKey && isClientIdValid) {
      onCancelEditingSpotifyKey()
      return
    }
    onBackToWelcome()
  }

  return (
    <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
      {/* Minimal top bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
        {onboardingStage === 'spotify' ? (
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/[0.09] text-white/90 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : (
          <span className="font-display select-none text-[17px] leading-none text-white/92">
            lune
          </span>
        )}

        <div className="flex items-center gap-2">
          {/* Translation target language pill */}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={isLanguageMenuOpen}
              onClick={() => {
                setIsLanguageMenuOpen((open) => !open)
                setIsAccountMenuOpen(false)
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-white/[0.08] px-3 text-xs font-semibold text-white/88 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white"
            >
              <span>{activeLanguage.shortLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 text-white/65" />
            </button>

            {isLanguageMenuOpen && (
              <>
                <div
                  aria-hidden="true"
                  onClick={() => setIsLanguageMenuOpen(false)}
                  className="fixed inset-0 z-30"
                />
                <div
                  role="listbox"
                  aria-label="Translation language"
                  style={{
                    animation: reducedMotion
                      ? 'none'
                      : `lune-popover-in 240ms ${APP_MOTION.settleCurve} both`,
                  }}
                  className="lune-animated origin-top-right absolute right-0 z-40 mt-2 w-40 rounded-2xl border border-white/14 bg-[#140E28]/95 p-1.5 shadow-[0_18px_42px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                >
                  {TARGET_LANGUAGES.map((option) => {
                    const selected = option.code === activeLanguage.code
                    return (
                      <button
                        key={option.code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onTargetLanguageChange(option.code)
                          setIsLanguageMenuOpen(false)
                        }}
                        className={[
                          'flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors',
                          selected
                            ? 'bg-white text-[#1A1030]'
                            : 'text-white/82 hover:bg-white/10 hover:text-white',
                        ].join(' ')}
                      >
                        <span>{option.name}</span>
                        <span className={selected ? 'text-[#1A1030]/70' : 'text-white/45'}>
                          {option.shortLabel}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>

          {/* Account pill when signed in, or Desktop link on Welcome */}
          {accountUser ? (
            <div className="relative">
              <button
                type="button"
                aria-expanded={isAccountMenuOpen}
                onClick={() => {
                  setIsAccountMenuOpen((open) => !open)
                  setIsLanguageMenuOpen(false)
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-white/[0.08] py-1 pl-1.5 pr-3 text-xs font-semibold text-white/90 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/[0.16]"
              >
                {accountUser.image ? (
                  <img
                    src={accountUser.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#D7C5FF] to-[#8FCAFF] text-[10px] font-extrabold text-[#160E2E]">
                    {(firstName[0] || 'U').toUpperCase()}
                  </span>
                )}
                <span className="max-w-[96px] truncate">{firstName || accountUser.name}</span>
              </button>

              {isAccountMenuOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setIsAccountMenuOpen(false)}
                    className="fixed inset-0 z-30"
                  />
                  <div
                    style={{
                      animation: reducedMotion
                        ? 'none'
                        : `lune-popover-in 240ms ${APP_MOTION.settleCurve} both`,
                    }}
                    className="lune-animated origin-top-right absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-white/14 bg-[#140E28]/95 p-2 shadow-[0_18px_42px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                  >
                    <p className="truncate px-2.5 py-1 text-[11px] text-white/55">
                      {accountUser.email}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountMenuOpen(false)
                        onSignOutGoogle()
                      }}
                      className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <a
              href={DESKTOP_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-full bg-white/[0.08] px-3 text-xs font-semibold text-white/85 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white"
            >
              <span>Desktop</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </header>

      {/* Main bottom-weighted stage leaving the photorealistic 3D moon completely open above */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-end pb-4 pt-56 text-center sm:pb-8 sm:pt-64 lg:pt-72">
        {onboardingStage === 'welcome' ? (
          <div
            key="welcome"
            style={{
              animation: reducedMotion
                ? 'none'
                : `lune-word-fade-in 260ms ${APP_MOTION.settleCurve} both`,
            }}
            className="flex w-full max-w-[440px] flex-col items-center"
          >
            <h1
              className="font-display lune-animated text-[36px] leading-[1.06] text-white [text-shadow:0_4px_28px_rgba(11,7,22,0.88)] sm:text-[46px]"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-stage-rise 420ms ${APP_MOTION.settleCurve} 40ms both`,
              }}
            >
              Sing it. Get it.
            </h1>

            <div
              className="lune-animated mt-6 flex w-full flex-col items-center gap-2.5 sm:mt-7 sm:w-auto sm:flex-row"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-stage-rise 460ms ${APP_MOTION.settleCurve} 110ms both`,
              }}
            >
              <Magnetic disabled={reducedMotion} className="w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isGoogleSigningIn}
                  onClick={onGoogleSignIn}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-white px-6 text-sm font-extrabold text-[#1A1030] shadow-[0_0_34px_rgba(255,255,255,0.34)] transition-all hover:bg-white/95 hover:shadow-[0_0_46px_rgba(255,255,255,0.52)] active:scale-[0.985] disabled:cursor-wait disabled:opacity-75 sm:w-auto"
                >
                  <GoogleMark />
                  <span>{isGoogleSigningIn ? 'Opening Google…' : 'Continue with Google'}</span>
                </button>
              </Magnetic>

              <Magnetic disabled={reducedMotion} strength={0.22} className="w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onStartDemo}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white/[0.09] px-5 text-sm font-bold text-white/92 ring-1 ring-white/12 backdrop-blur-md transition-colors hover:bg-white/[0.18] hover:text-white sm:w-auto"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Demo</span>
                </button>
              </Magnetic>
            </div>

            {error && (
              <p
                key={`welcome-error-${error}`}
                role="alert"
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-error-in 360ms ${APP_MOTION.settleCurve} both`,
                }}
                className="lune-animated mt-4 w-full rounded-2xl bg-rose-400/12 px-3.5 py-2 text-xs font-medium text-rose-100 ring-1 ring-rose-300/25 backdrop-blur-md"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={onContinueWithoutAccount}
              className="mt-2 cursor-pointer px-4 py-3 text-xs font-semibold text-white/55 transition-colors hover:text-white/85"
            >
              Continue without an account
            </button>
          </div>
        ) : isSpotifyReadyView ? (
          /* Stage 2B: Returning user or freshly pasted key — 1 tap Connect */
          <div
            key="spotify-ready"
            style={{
              animation: reducedMotion
                ? 'none'
                : `lune-stage-rise 400ms ${APP_MOTION.settleCurve} both`,
            }}
            className="lune-animated flex w-full max-w-[440px] flex-col items-center"
          >
            <h1 className="font-display text-[32px] leading-[1.08] text-white [text-shadow:0_4px_28px_rgba(11,7,22,0.88)] sm:text-[40px]">
              {firstName ? `Ready, ${firstName}` : 'Ready to connect'}
            </h1>

            <div className="mt-5 flex w-full justify-center sm:w-auto">
              <Magnetic disabled={reducedMotion} className="w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isAuthenticating}
                  onClick={onSubmit}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-7 text-sm font-extrabold text-[#1A1030] shadow-[0_0_44px_rgba(255,255,255,0.50)] transition-all hover:bg-white/95 hover:shadow-[0_0_56px_rgba(255,255,255,0.68)] active:scale-[0.985] disabled:cursor-wait disabled:opacity-75 sm:w-auto"
                >
                  <span>{isAuthenticating ? 'Connecting…' : 'Connect Spotify'}</span>
                  {!isAuthenticating && <ArrowRight className="h-4 w-4 stroke-[2.5]" />}
                </button>
              </Magnetic>
            </div>

            {error && (
              <p
                key={`welcome-error-${error}`}
                role="alert"
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-error-in 360ms ${APP_MOTION.settleCurve} both`,
                }}
                className="lune-animated mt-4 w-full rounded-2xl bg-rose-400/12 px-3.5 py-2 text-xs font-medium text-rose-100 ring-1 ring-rose-300/25 backdrop-blur-md"
              >
                {error}
              </p>
            )}

            <div className="mt-4 flex items-center justify-center gap-3 text-xs font-semibold text-white/55">
              <button
                type="button"
                onClick={onStartEditingSpotifyKey}
                className="cursor-pointer transition-colors hover:text-white/88"
              >
                Change Spotify key
              </button>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <button
                type="button"
                onClick={onStartDemo}
                className="cursor-pointer transition-colors hover:text-white/88"
              >
                Try demo
              </button>
            </div>
            <SpotifySafety reducedMotion={reducedMotion} className="mt-4" />
          </div>
        ) : (
          /* Stage 2A: First-time Spotify setup — all 3 steps upfront with live checkmarks */
          <form
            key="spotify-steps"
            onSubmit={handleSubmit}
            style={{
              animation: reducedMotion
                ? 'none'
                : `lune-stage-rise 380ms ${APP_MOTION.settleCurve} both`,
            }}
            className="lune-animated flex w-full max-w-[660px] flex-col items-center"
          >
            <h1 className="font-display text-[30px] leading-[1.08] text-white [text-shadow:0_4px_28px_rgba(11,7,22,0.88)] sm:text-[36px]">
              Connect Spotify
            </h1>

            <div className="mt-5 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-[1fr_1fr_1.35fr]">
              {/* Step 1: Create Spotify app */}
              <div
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-stage-rise 380ms ${APP_MOTION.settleCurve} 40ms both`,
                }}
                className={[
                  'lune-animated flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 backdrop-blur-xl transition-colors',
                  openedDashboard
                    ? 'border-white/35 bg-white/[0.09]'
                    : 'border-white/14 bg-[#100B20]/65',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <span
                    className={[
                      'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-extrabold',
                      openedDashboard
                        ? 'bg-white text-[#1A1030]'
                        : 'bg-white/15 text-white',
                    ].join(' ')}
                  >
                    {openedDashboard ? <Check className="h-3 w-3 stroke-[3]" /> : '1'}
                  </span>
                  <span>Create app</span>
                </div>
                <p className="text-[11px] text-white/58">
                  Tick <strong className="text-white/85">Web API</strong>
                </p>
                <a
                  href={SPOTIFY_DASHBOARD_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setOpenedDashboard(true)}
                  className={[
                    'flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors',
                    !openedDashboard
                      ? 'bg-white text-[#1A1030] hover:bg-white/92'
                      : 'bg-white/14 text-white hover:bg-white/22',
                  ].join(' ')}
                >
                  <span>Spotify Dashboard</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Step 2: Copy Redirect URI */}
              <div
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-stage-rise 380ms ${APP_MOTION.settleCurve} 105ms both`,
                }}
                className={[
                  'lune-animated flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 backdrop-blur-xl transition-colors',
                  hasCopiedUri
                    ? 'border-white/35 bg-white/[0.09]'
                    : openedDashboard
                      ? 'border-white/45 bg-[#100B20]/70 shadow-[0_0_26px_rgba(178,152,255,0.16)]'
                      : 'border-white/14 bg-[#100B20]/65',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <span
                    className={[
                      'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-extrabold',
                      hasCopiedUri ? 'bg-white text-[#1A1030]' : 'bg-white/15 text-white',
                    ].join(' ')}
                  >
                    {hasCopiedUri ? <Check className="h-3 w-3 stroke-[3]" /> : '2'}
                  </span>
                  <span>Redirect URI</span>
                </div>
                <code className="block truncate font-mono text-[10.5px] text-white/68">
                  {shortRedirectUri}
                </code>
                <button
                  type="button"
                  onClick={handleCopyClick}
                  aria-label="Copy redirect URI"
                  className={[
                    'flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors',
                    copiedRedirect
                      ? 'bg-white text-[#1A1030]'
                      : openedDashboard && !hasCopiedUri
                        ? 'bg-white text-[#1A1030] hover:bg-white/92'
                        : 'bg-white/14 text-white hover:bg-white/22',
                  ].join(' ')}
                >
                  {copiedRedirect ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy URI</span>
                    </>
                  )}
                </button>
              </div>

              {/* Step 3: Paste Spotify Client ID */}
              <div
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-stage-rise 380ms ${APP_MOTION.settleCurve} 170ms both`,
                }}
                className={[
                  'lune-animated flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 backdrop-blur-xl transition-colors',
                  isClientIdValid
                    ? 'border-white/45 bg-white/[0.11]'
                    : hasCopiedUri
                      ? 'border-white/45 bg-[#100B20]/70 shadow-[0_0_26px_rgba(178,152,255,0.16)]'
                      : 'border-white/14 bg-[#100B20]/65',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                  <span
                    className={[
                      'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-extrabold',
                      isClientIdValid ? 'bg-white text-[#1A1030]' : 'bg-white/15 text-white',
                    ].join(' ')}
                  >
                    {isClientIdValid ? <Check className="h-3 w-3 stroke-[3]" /> : '3'}
                  </span>
                  <span>Client ID</span>
                </div>
                <p className="text-[11px] text-white/58">
                  {accountUser ? 'Saved to your account' : 'Stays on this device'}
                </p>
                <div className="relative flex h-9 items-center rounded-full border border-white/18 bg-white/[0.08] pl-3.5 pr-1 focus-within:border-white/50">
                  <label htmlFor="spotify-client-id" className="sr-only">
                    Spotify Client ID
                  </label>
                  <input
                    ref={inputRef}
                    id="spotify-client-id"
                    type="text"
                    value={clientId}
                    onChange={(event) => onClientIdChange(event.target.value)}
                    placeholder="Paste key…"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full min-w-0 bg-transparent pr-14 text-xs text-white placeholder-white/42 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handlePasteClick()}
                    aria-label="Paste Spotify Client ID from clipboard"
                    className="absolute right-1 inline-flex h-7 cursor-pointer items-center rounded-full bg-white px-2.5 text-[11px] font-extrabold text-[#1A1030] transition-colors hover:bg-white/90"
                  >
                    {trimmedLength > 0 && !isClientIdValid ? `${trimmedLength}/32` : 'Paste'}
                  </button>
                </div>
              </div>
            </div>

            {error && (
              <p
                key={`setup-error-${error}`}
                role="alert"
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-error-in 360ms ${APP_MOTION.settleCurve} both`,
                }}
                className="lune-animated mt-3 w-full max-w-md rounded-2xl bg-rose-400/12 px-3.5 py-2 text-xs font-medium text-rose-100 ring-1 ring-rose-300/25 backdrop-blur-md"
              >
                {error}
              </p>
            )}

            {isLocalhost && (
              <div
                role="alert"
                style={{
                  animation: reducedMotion
                    ? 'none'
                    : `lune-error-in 360ms ${APP_MOTION.settleCurve} both`,
                }}
                className="lune-animated mt-3 flex w-full max-w-md items-start gap-2.5 rounded-2xl bg-amber-400/12 px-3.5 py-2.5 text-left text-xs leading-relaxed text-amber-100 ring-1 ring-amber-300/25 backdrop-blur-md"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Spotify rejects <code className="font-semibold">localhost</code>. Open{' '}
                  <code className="font-semibold">http://127.0.0.1:5173</code> instead.
                </span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-center gap-3 text-xs font-semibold text-white/52">
              <span>Paste a 32-char key to unlock Connect</span>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <button
                type="button"
                onClick={onStartDemo}
                className="cursor-pointer text-white/75 transition-colors hover:text-white"
              >
                Try demo
              </button>
            </div>
            <SpotifySafety reducedMotion={reducedMotion} className="mt-4" />
          </form>
        )}
      </main>
    </div>
  )
}

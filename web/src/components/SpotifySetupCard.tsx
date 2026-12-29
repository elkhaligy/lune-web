import { type FormEvent, useRef, useState } from 'react'
import { AlertTriangle, ArrowRight, ArrowUpRight, Check, Copy, Play } from 'lucide-react'
import { APP_MOTION } from '@/theme/tokens'

const SPOTIFY_DASHBOARD_URL = 'https://developer.spotify.com/dashboard'
const DESKTOP_RELEASES_URL = 'https://github.com/elkhaligy/lune/releases/latest'

interface SpotifySetupCardProps {
  clientId: string
  isClientIdValid: boolean
  redirectUri: string
  isLocalhost: boolean
  isAuthenticating: boolean
  copiedRedirect: boolean
  error: string | null
  isGuideOpen: boolean
  reducedMotion: boolean
  onClientIdChange: (value: string) => void
  onPasteClientId: () => Promise<boolean>
  onCopyRedirect: () => void
  onToggleGuide: () => void
  onSubmit: () => void
  onStartDemo: () => void
}

/**
 * Moonrise Horizon setup overlay for Spotify's Bring-Your-Own-App PKCE flow,
 * with a unified spotlight bar on desktop, thumb-friendly stacked controls on
 * mobile, expandable 3-step guide, and instant Demo Song entry point.
 */
export function SpotifySetupCard({
  clientId,
  isClientIdValid,
  redirectUri,
  isLocalhost,
  isAuthenticating,
  copiedRedirect,
  error,
  isGuideOpen,
  reducedMotion,
  onClientIdChange,
  onPasteClientId,
  onCopyRedirect,
  onToggleGuide,
  onSubmit,
  onStartDemo,
}: SpotifySetupCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [openedDashboard, setOpenedDashboard] = useState(false)
  const [hasCopiedUri, setHasCopiedUri] = useState(false)

  const trimmedLength = clientId.trim().length
  const displayRedirectUri = redirectUri || 'http://127.0.0.1:5173/callback'
  const shortRedirectUri = displayRedirectUri.replace(/^https?:\/\//, '')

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

  return (
    <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
      {/* Minimal top bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
        <span className="font-display select-none text-[17px] leading-none text-white/90">
          lune
        </span>
        <a
          href={DESKTOP_RELEASES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-white/85 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white"
        >
          <span className="sm:hidden">Desktop</span>
          <span className="hidden sm:inline">Desktop (no key)</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </header>

      {/* Main centered hero + spotlight controls */}
      <main
        className={[
          'mx-auto flex w-full max-w-2xl flex-1 flex-col items-center text-center',
          isGuideOpen
            ? 'justify-start pt-[78px] sm:justify-center sm:pt-12'
            : 'justify-center pt-[96px] sm:pt-14',
        ].join(' ')}
        style={{
          transition: reducedMotion ? 'none' : `padding-top 240ms ${APP_MOTION.settleCurve}`,
        }}
      >
        <h1 className="font-display text-[32px] leading-[1.1] text-white [text-shadow:0_4px_28px_rgba(11,7,22,0.82)] [word-spacing:0.05em] sm:text-[42px]">
          Sing it. Get it.
        </h1>

        <p className="mt-2.5 max-w-[290px] text-[13.5px] leading-relaxed text-white/80 [text-shadow:0_2px_16px_rgba(11,7,22,0.90)] sm:max-w-[430px] sm:text-[15px]">
          Synced Spotify lyrics with English under every line.{' '}
          <span className="hidden sm:inline">Paste your free Spotify Client ID to begin.</span>
        </p>

        {/* Spotlight bar on desktop, thumb-friendly 2-row stack on mobile */}
        <form onSubmit={handleSubmit} className="mt-6 w-full max-w-[520px] sm:mt-7">
          <label htmlFor="spotify-client-id" className="sr-only">
            Spotify Client ID
          </label>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:border sm:border-white/16 sm:bg-[#120C24]/60 sm:p-1.5 sm:pl-5 sm:shadow-[0_18px_46px_rgba(0,0,0,0.44)] sm:backdrop-blur-2xl sm:transition-colors sm:focus-within:border-white/45">
            <div className="relative flex flex-1 items-center rounded-2xl border border-white/16 bg-[#120C24]/65 backdrop-blur-2xl transition-colors focus-within:border-white/45 sm:rounded-none sm:border-0 sm:bg-transparent sm:backdrop-blur-none">
              <input
                ref={inputRef}
                id="spotify-client-id"
                type="text"
                value={clientId}
                onChange={(event) => onClientIdChange(event.target.value)}
                placeholder="Paste your Spotify Client ID…"
                autoComplete="off"
                spellCheck={false}
                className="h-12 w-full bg-transparent pl-4 pr-24 text-[13.5px] text-white placeholder-white/42 outline-none sm:h-10 sm:pl-0 sm:pr-22 sm:text-[13.5px]"
              />

              {isClientIdValid ? (
                <span
                  aria-live="polite"
                  className="pointer-events-none absolute right-2 inline-flex h-8 items-center gap-1 rounded-full bg-white/95 px-3 text-[11.5px] font-bold text-[#1A1030] sm:right-0 sm:h-7"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                  Ready
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handlePasteClick()}
                  aria-label="Paste Spotify Client ID from clipboard"
                  className="absolute right-2 inline-flex h-8 cursor-pointer items-center rounded-full bg-white/12 px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-white/22 sm:right-0 sm:h-7"
                >
                  {trimmedLength > 0 ? `${trimmedLength}/32` : 'Paste'}
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isAuthenticating}
              className={[
                'flex h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-5 text-sm font-extrabold text-[#1A1030] transition-all hover:scale-[1.015] hover:bg-white/95 active:scale-[0.985] disabled:cursor-wait disabled:opacity-70 sm:h-10 sm:w-auto',
                isClientIdValid
                  ? 'shadow-[0_0_34px_rgba(255,255,255,0.58)]'
                  : 'shadow-[0_0_24px_rgba(255,255,255,0.28)]',
              ].join(' ')}
            >
              {isAuthenticating ? (
                'Connecting…'
              ) : (
                <>
                  <span className="sm:hidden">Connect with Spotify</span>
                  <span className="hidden sm:inline">Connect</span>
                  <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-2xl bg-rose-400/12 px-3.5 py-2 text-xs font-medium text-rose-100 ring-1 ring-rose-300/25 backdrop-blur-md"
            >
              {error}
            </p>
          )}

          {isLocalhost && (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-amber-400/12 px-3.5 py-2.5 text-left text-xs leading-relaxed text-amber-100 ring-1 ring-amber-300/25 backdrop-blur-md">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Spotify does not accept <code className="font-semibold">localhost</code> redirect
                URIs. Open this app at <code className="font-semibold">http://127.0.0.1:5173</code>{' '}
                instead.
              </span>
            </div>
          )}

          {/* Secondary actions */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-3.5 sm:flex sm:items-center sm:justify-center sm:gap-2.5">
            <button
              type="button"
              aria-expanded={isGuideOpen}
              aria-controls="spotify-setup-guide"
              onClick={onToggleGuide}
              className="flex h-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.09] px-3.5 text-xs font-semibold text-white/88 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white sm:h-9 sm:px-4"
            >
              <span className="sm:hidden">
                {isGuideOpen ? 'Hide guide' : 'Get a key (30s)'}
              </span>
              <span className="hidden sm:inline">
                {isGuideOpen ? 'Hide setup guide' : 'How do I get a key? (30s)'}
              </span>
            </button>

            <button
              type="button"
              onClick={onStartDemo}
              className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 text-xs font-semibold text-white/88 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white sm:h-9 sm:px-4"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="sm:hidden">Demo song</span>
              <span className="hidden sm:inline">Try demo song</span>
            </button>
          </div>
        </form>

        {/* Expandable 3-step setup guide */}
        {isGuideOpen && (
          <section
            id="spotify-setup-guide"
            aria-label="Spotify Developer key setup steps"
            style={{
              animation: reducedMotion
                ? 'none'
                : `lune-word-fade-in 240ms ${APP_MOTION.settleCurve} both`,
            }}
            className="mt-4 w-full max-w-[648px] text-left"
          >
            {/* Desktop 3-column glass strip */}
            <div className="hidden grid-cols-3 gap-2.5 sm:grid">
              <div className="flex flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-[#0E0A1E]/58 p-3.5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold tracking-wider text-white/55 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    {openedDashboard && <Check className="h-3.5 w-3.5 text-white" />}
                    Step 1
                  </span>
                  <a
                    href={SPOTIFY_DASHBOARD_URL}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setOpenedDashboard(true)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold tracking-normal text-white normal-case transition-colors hover:bg-white/22"
                  >
                    Open
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>
                <div>
                  <p className="text-xs font-semibold text-white/92">
                    Create an app in Spotify Dashboard
                  </p>
                  <p className="mt-1 text-[11px] text-white/55">
                    Tick <strong className="text-white/80">Web API</strong> before saving
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-[#0E0A1E]/58 p-3.5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold tracking-wider text-white/55 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    {hasCopiedUri && <Check className="h-3.5 w-3.5 text-white" />}
                    Step 2
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyClick}
                    aria-label="Copy redirect URI"
                    className={[
                      'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-normal normal-case transition-colors',
                      copiedRedirect
                        ? 'bg-white/95 text-[#1A1030]'
                        : 'bg-white/12 text-white hover:bg-white/22',
                    ].join(' ')}
                  >
                    {copiedRedirect ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy URI
                      </>
                    )}
                  </button>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white/92">Add the Redirect URI</p>
                  <code className="mt-1 block truncate font-mono text-[11px] text-white/75">
                    {shortRedirectUri}
                  </code>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-[#0E0A1E]/58 p-3.5 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold tracking-wider text-white/55 uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    {isClientIdValid && <Check className="h-3.5 w-3.5 text-white" />}
                    Step 3
                  </span>
                  <span className={isClientIdValid ? 'text-white' : ''}>
                    {isClientIdValid ? 'Done' : 'Ready'}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-white/92">Paste Client ID above</p>
                  <p className="mt-1 text-[11px] text-white/55">
                    No client secret or backend account needed
                  </p>
                </div>
              </div>
            </div>

            {/* Mobile stacked glass checklist */}
            <div className="flex flex-col gap-2.5 rounded-[20px] border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur-xl sm:hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span
                    className={[
                      'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold',
                      openedDashboard ? 'bg-white text-[#1A1030]' : 'bg-white/14 text-white',
                    ].join(' ')}
                  >
                    {openedDashboard ? <Check className="h-3 w-3 stroke-[3]" /> : '1'}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-white">Create Spotify app</p>
                    <p className="text-[11px] text-white/58">
                      Tick <strong className="text-white/85">Web API</strong> before saving
                    </p>
                  </div>
                </div>
                <a
                  href={SPOTIFY_DASHBOARD_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setOpenedDashboard(true)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/14 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  Open
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              </div>

              <div className="h-px bg-white/[0.08]" />

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className={[
                      'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold',
                      hasCopiedUri ? 'bg-white text-[#1A1030]' : 'bg-white/14 text-white',
                    ].join(' ')}
                  >
                    {hasCopiedUri ? <Check className="h-3 w-3 stroke-[3]" /> : '2'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">Add Redirect URI</p>
                    <code className="block truncate font-mono text-[10.5px] text-white/75">
                      {shortRedirectUri}
                    </code>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyClick}
                  aria-label="Copy redirect URI"
                  className={[
                    'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold',
                    copiedRedirect ? 'bg-white/95 text-[#1A1030]' : 'bg-white/14 text-white',
                  ].join(' ')}
                >
                  {copiedRedirect ? (
                    <>
                      <Check className="h-3 w-3" />
                      Copied
                    </>
                  ) : (
                    'Copy'
                  )}
                </button>
              </div>

              <div className="h-px bg-white/[0.08]" />

              <div className="flex items-start gap-2.5">
                <span
                  className={[
                    'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold',
                    isClientIdValid ? 'bg-white text-[#1A1030]' : 'bg-white/14 text-white',
                  ].join(' ')}
                >
                  {isClientIdValid ? <Check className="h-3 w-3 stroke-[3]" /> : '3'}
                </span>
                <div>
                  <p className="text-xs font-bold text-white">Paste Client ID above</p>
                  <p className="text-[11px] text-white/58">
                    {isClientIdValid
                      ? '32-character key looks good'
                      : 'Stays in your browser only'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Quiet footer note */}
      <footer className="mx-auto mt-6 w-full max-w-xl text-center text-[11px] leading-relaxed text-white/45">
        Your free Spotify key stays on this device. Playback controls require Spotify Premium;
        reading lyrics works on any account.
      </footer>
    </div>
  )
}

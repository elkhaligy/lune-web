import type { FormEvent } from 'react'
import { AlertTriangle, Check, Copy, ExternalLink, Play } from 'lucide-react'
import { EclipseMark } from '@/components/BrandMark'

interface SpotifySetupCardProps {
  clientId: string
  redirectUri: string
  isLocalhost: boolean
  isAuthenticating: boolean
  copiedRedirect: boolean
  error: string | null
  onClientIdChange: (value: string) => void
  onCopyRedirect: () => void
  onSubmit: () => void
  onStartDemo: () => void
}

/**
 * Guided setup card for Spotify's Bring-Your-Own-App PKCE OAuth flow,
 * plus an instant Demo Song entry point.
 */
export function SpotifySetupCard({
  clientId,
  redirectUri,
  isLocalhost,
  isAuthenticating,
  copiedRedirect,
  error,
  onClientIdChange,
  onCopyRedirect,
  onSubmit,
  onStartDemo,
}: SpotifySetupCardProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <div className="relative z-10 mx-auto flex h-full w-full max-w-xl flex-col justify-center overflow-y-auto px-6 py-10">
      <div className="rounded-[28px] bg-white/[0.07] p-7 shadow-[0_28px_80px_rgba(0,0,0,0.48)] ring-1 ring-white/12 backdrop-blur-2xl sm:p-9">
        {/* Header */}
        <div className="flex items-center gap-3.5">
          <EclipseMark size={40} />
          <div>
            <h1 className="font-display text-2xl text-white sm:text-3xl">lune</h1>
            <p className="text-sm text-white/65">
              Synced Spotify lyrics with English under each line.
            </p>
          </div>
        </div>

        {/* Why developer flow */}
        <p className="mt-5 text-sm leading-relaxed text-white/75">
          Spotify limits personal web apps to 5 accounts, so Lune Web connects directly from your
          browser using your own free Spotify Developer Client ID (PKCE OAuth — no backend or client
          secret).
        </p>

        {isLocalhost && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-400/12 px-4 py-3 text-xs leading-relaxed text-amber-100 ring-1 ring-amber-300/25">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Spotify does not accept <code className="font-semibold">localhost</code> redirect
              URIs. Open this app at <code className="font-semibold">http://127.0.0.1:5173</code>{' '}
              instead.
            </span>
          </div>
        )}

        {/* Step 1: Redirect URI */}
        <div className="mt-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-white/70 uppercase">
              1. Add Redirect URI in Spotify Dashboard
            </span>
            <a
              href="https://developer.spotify.com/dashboard"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-white/85 underline decoration-white/35 underline-offset-4 transition-colors hover:text-white"
            >
              Open Dashboard
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl bg-black/35 px-3.5 py-2.5 ring-1 ring-white/10">
            <code className="truncate text-xs font-medium text-white/90 sm:text-sm">
              {redirectUri || 'http://127.0.0.1:5173/callback'}
            </code>
            <button
              type="button"
              onClick={onCopyRedirect}
              aria-label="Copy redirect URI"
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/22"
            >
              {copiedRedirect ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {/* Step 2: Client ID form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <label
            htmlFor="spotify-client-id"
            className="block text-xs font-semibold tracking-wide text-white/70 uppercase"
          >
            2. Paste your Spotify Client ID
          </label>
          <input
            id="spotify-client-id"
            type="text"
            value={clientId}
            onChange={(event) => onClientIdChange(event.target.value)}
            placeholder="e.g. 4a8f1c9b2e7d..."
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-2xl bg-black/35 px-4 py-3 text-sm text-white placeholder-white/35 ring-1 ring-white/14 outline-none transition-colors focus:ring-white/45"
          />

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <button
              type="submit"
              disabled={isAuthenticating}
              className="flex flex-1 cursor-pointer items-center justify-center rounded-full bg-white px-5 py-3 text-sm font-bold text-[#1A1030] shadow-[0_0_24px_rgba(255,255,255,0.28)] transition-all hover:scale-[1.01] hover:bg-white/95 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
            >
              {isAuthenticating ? 'Connecting to Spotify…' : 'Connect with Spotify'}
            </button>

            <button
              type="button"
              onClick={onStartDemo}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/18"
            >
              <Play className="h-4 w-4 fill-current" />
              Try Demo Song
            </button>
          </div>
        </form>

        <p className="mt-5 text-[11px] leading-relaxed text-white/45">
          Enable <strong>Web API</strong> when creating your app. Playback controls (play, pause,
          seek, volume) require Spotify Premium; reading the current song works on any account.
        </p>
      </div>
    </div>
  )
}

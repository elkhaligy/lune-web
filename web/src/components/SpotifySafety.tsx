import { ShieldCheck } from 'lucide-react'

/**
 * What is true about the Spotify sign-in: it happens on Spotify's own page and
 * the token stays in this browser, never reaching Lune's server.
 */
export function SpotifySafety({
  reducedMotion,
  className = '',
}: {
  reducedMotion: boolean
  className?: string
}) {
  return (
    <div
      className={`lune-animated flex items-center gap-3 rounded-2xl bg-emerald-300/[0.07] p-3 text-left ring-1 ring-emerald-200/20 backdrop-blur-md ${className}`}
      style={{
        animation: reducedMotion
          ? 'none'
          : 'lune-stage-rise 420ms cubic-bezier(0.2, 0.9, 0.2, 1) 200ms both',
      }}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_6px_18px_rgba(16,185,129,0.4)]">
        <ShieldCheck className="h-5 w-5 text-white" />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-bold text-white">Your Spotify stays private</span>
        <span className="block text-xs leading-snug text-white/60">
          Lune never sees your password. Your login is kept only in this browser.
        </span>
      </span>
    </div>
  )
}

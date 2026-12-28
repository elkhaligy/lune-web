import { memo } from 'react'
import { ListMusic, LogOut, Star } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { centerOfButton, type OverlayOrigin } from '@/components/panelGradient'
import type { AuthMode } from '@/models/auth'

interface TopBarProps {
  mode: AuthMode | null
  savedWordsCount: number
  trackKey: string
  hideOnMobile: boolean
  reducedMotion: boolean
  onOpenPlaylists: (origin: OverlayOrigin) => void
  onOpenWords: (origin: OverlayOrigin) => void
  onDisconnect: () => void
}

export const TopBar = memo(function TopBar({
  mode,
  savedWordsCount,
  trackKey,
  hideOnMobile,
  reducedMotion,
  onOpenPlaylists,
  onOpenWords,
  onDisconnect,
}: TopBarProps) {
  return (
    <header
      className={`relative z-20 h-16 shrink-0 items-center justify-between gap-3 px-6 sm:px-8 ${
        hideOnMobile ? 'hidden lg:flex' : 'flex'
      }`}
    >
      <div className="flex items-center gap-3 select-none">
        <BrandMark songId={trackKey} reducedMotion={reducedMotion} />
        {mode === 'demo' && (
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-white/75 backdrop-blur-md">
            Demo
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={(event) => onOpenPlaylists(centerOfButton(event))}
          aria-label="Spotify playlists"
          title="Spotify playlists"
          className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-2 text-sm font-medium text-white/85 backdrop-blur-md transition-colors duration-150 hover:bg-white/16 hover:text-white sm:gap-2"
        >
          <ListMusic className="h-4 w-4" />
          <span className="hidden sm:inline">Playlists</span>
        </button>

        <button
          type="button"
          onClick={(event) => onOpenWords(centerOfButton(event))}
          aria-label="My saved words"
          title="My saved words"
          className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-2 text-sm font-medium text-white/85 backdrop-blur-md transition-colors duration-150 hover:bg-white/16 hover:text-white sm:gap-2"
        >
          <Star className="h-4 w-4" />
          <span className="hidden sm:inline">My words</span>
          {savedWordsCount > 0 && (
            <span className="rounded-full bg-white/16 px-1.5 py-0.5 text-xs font-bold tabular-nums">
              {savedWordsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onDisconnect}
          aria-label={mode === 'demo' ? 'Connect Spotify' : 'Disconnect Spotify'}
          title={mode === 'demo' ? 'Connect Spotify' : 'Disconnect Spotify'}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-white/8 px-3.5 py-2 text-sm font-medium text-white/75 backdrop-blur-md transition-colors duration-150 hover:bg-white/16 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">
            {mode === 'demo' ? 'Connect Spotify' : 'Disconnect'}
          </span>
        </button>
      </div>
    </header>
  )
})

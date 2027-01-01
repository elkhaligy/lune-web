import { memo, useRef, useState, type PointerEvent } from 'react'
import { ListMusic, Star } from 'lucide-react'
import { AccountAvatar } from '@/components/AccountAvatar'
import { centerOfButton, type OverlayOrigin } from '@/components/panelGradient'
import type { AccountUser } from '@/models/auth'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import type { Track } from '@/models/track'

interface MobileVinylHeaderProps {
  track: Track
  user: AccountUser | null
  isPlaying: boolean
  positionSeconds: number
  durationSeconds: number
  savedWordsCount: number
  reducedMotion: boolean
  onSeek: (seconds: number) => void
  onOpenCover: () => void
  onOpenPlaylists: (origin: OverlayOrigin) => void
  onOpenWords: (origin: OverlayOrigin) => void
  onOpenAccount: () => void
}

const LIQUID_PILL_CLASS =
  'flex h-[56px] items-center rounded-full bg-gradient-to-b from-white/[0.14] to-white/[0.06] backdrop-blur-2xl shadow-[0_12px_30px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.05)]'

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/**
 * Matching `56px` Liquid Glass Split top bar for mobile (`< lg`), mirroring
 * the specular capsules of `MobileBottomDock`:
 * - Left pill: crisp `40px` album cover, song title, artist & time, plus a
 *   luminous progress hairline tucked inside the bottom edge (drag across the
 *   pill to scrub, or tap to open the full cover + volume sheet)
 * - Right pill: My words (`★`) and Disconnect buttons at the exact same `56px` height
 */
export const MobileVinylHeader = memo(function MobileVinylHeader({
  track,
  user,
  positionSeconds,
  durationSeconds,
  savedWordsCount,
  reducedMotion,
  onSeek,
  onOpenCover,
  onOpenPlaylists,
  onOpenWords,
  onOpenAccount,
}: MobileVinylHeaderProps) {
  const pillRef = useRef<HTMLDivElement>(null)
  const dragStartXRef = useRef<number | null>(null)
  const didDragRef = useRef(false)
  const [dragFraction, setDragFraction] = useState<number | null>(null)

  const liveFraction =
    durationSeconds > 0 ? Math.min(1, Math.max(0, positionSeconds / durationSeconds)) : 0
  const fraction = dragFraction ?? liveFraction
  const shownSeconds = dragFraction !== null ? dragFraction * durationSeconds : positionSeconds

  const fractionAt = (clientX: number): number => {
    const rect = pillRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.min(0.999, Math.max(0, (clientX - rect.left) / rect.width))
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragStartXRef.current = event.clientX
    didDragRef.current = false
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || durationSeconds <= 0) return
    if (Math.abs(event.clientX - dragStartXRef.current) > 8) {
      didDragRef.current = true
    }
    if (didDragRef.current) {
      setDragFraction(fractionAt(event.clientX))
    }
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return
    const wasDrag = didDragRef.current
    dragStartXRef.current = null
    didDragRef.current = false

    if (wasDrag) {
      const finalFraction = fractionAt(event.clientX)
      setDragFraction(null)
      onSeek(finalFraction * durationSeconds)
    } else {
      setDragFraction(null)
      onOpenCover()
    }
  }

  return (
    <header className="relative z-20 shrink-0 px-4 pt-3 pb-1 select-none lg:hidden">
      <div className="mx-auto flex w-full max-w-md items-center gap-2.5">
        {/* Left Liquid Glass Track Pill (exact 56px height, mirrors bottom dock) */}
        <div
          ref={pillRef}
          role="slider"
          tabIndex={0}
          aria-label="Current track and song progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(durationSeconds)}
          aria-valuenow={Math.round(shownSeconds)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragStartXRef.current = null
            didDragRef.current = false
            setDragFraction(null)
          }}
          title="Tap for cover & volume, or drag horizontally to seek"
          className={`${LIQUID_PILL_CLASS} relative min-w-0 flex-1 cursor-pointer touch-none gap-3 overflow-hidden pl-2 pr-4 outline-none focus-visible:ring-2 focus-visible:ring-white/60`}
        >
          {/* Crisp 40px album cover thumbnail */}
          <div
            key={track.id}
            className="lune-animated h-10 w-10 shrink-0 overflow-hidden max-[359px]:hidden rounded-full bg-white/10 shadow-[0_4px_14px_rgba(0,0,0,0.45)] ring-1 ring-white/15"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-cover-arrive 550ms cubic-bezier(0.2, 0.9, 0.2, 1)',
            }}
          >
            {track.coverUrl ? (
              <img
                src={track.coverUrl}
                alt={track.title}
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-white/15" />
            )}
          </div>

          {/* Song title + artist & time */}
          <div
            key={`meta-${track.id}`}
            className="lune-animated min-w-0 flex-1"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-song-text-in 380ms cubic-bezier(0.2, 0.9, 0.2, 1)',
            }}
          >
            <h1
              dir={isRightToLeftText(track.title) ? 'rtl' : 'ltr'}
              className={`font-display truncate text-[15px] leading-tight text-white ${
                containsArabic(track.title) ? 'font-display-arabic' : ''
              }`}
            >
              {track.title}
            </h1>
            <p className="mt-0.5 truncate text-[11.5px] font-medium text-white/62 tabular-nums">
              {track.artist}
              {durationSeconds > 0 && ` · ${formatTime(shownSeconds)} / ${formatTime(durationSeconds)}`}
            </p>
          </div>

          {/* Luminous progress hairline tucked cleanly along the bottom curve */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 bottom-0 h-[2.5px] overflow-hidden rounded-full bg-white/14"
          >
            <div
              className="h-full rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
              style={{ width: `${fraction * 100}%` }}
            />
          </div>
        </div>

        {/* Right Liquid Glass Action Pill (exact 56px height) */}
        <div className={`${LIQUID_PILL_CLASS} shrink-0 gap-0.5 px-1.5`}>
          <button
            type="button"
            onClick={(event) => onOpenPlaylists(centerOfButton(event))}
            aria-label="Spotify playlists"
            title="Spotify playlists"
            className="flex h-11 w-9 min-[360px]:w-10 cursor-pointer items-center justify-center rounded-full text-white/85 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ListMusic className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={(event) => onOpenWords(centerOfButton(event))}
            aria-label="My saved words"
            title="My saved words"
            className="relative flex h-11 w-9 min-[360px]:w-10 cursor-pointer items-center justify-center rounded-full text-white/85 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Star className="h-[18px] w-[18px]" />
            {savedWordsCount > 0 && (
              <span className="absolute top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-extrabold text-[#1A1030] tabular-nums">
                {savedWordsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Account and settings"
            title="Account and settings"
            className="flex h-11 w-9 min-[360px]:w-10 cursor-pointer items-center justify-center rounded-full outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <AccountAvatar user={user} sizeClass="h-6 w-6" />
          </button>
        </div>
      </div>
    </header>
  )
})

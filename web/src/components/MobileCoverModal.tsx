import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { CoverArt } from '@/components/CoverArt'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import type { Track } from '@/models/track'

interface MobileCoverModalProps {
  isOpen: boolean
  track: Track | null
  isPlaying: boolean
  volume: number
  showVolumeRing: boolean
  reducedMotion: boolean
  seekSlot: ReactNode
  onVolumeChange: (delta: number) => void
  onClose: () => void
}

/**
 * Expanded album cover + drag-to-adjust volume sheet opened by tapping the
 * compact cover thumbnail in the mobile header.
 */
export function MobileCoverModal({
  isOpen,
  track,
  isPlaying,
  volume,
  showVolumeRing,
  reducedMotion,
  seekSlot,
  onVolumeChange,
  onClose,
}: MobileCoverModalProps) {
  return (
    <div
      aria-hidden={!isOpen}
      onClick={onClose}
      className={`lune-animated fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0B0716]/72 px-8 backdrop-blur-2xl lg:hidden ${
        isOpen ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        opacity: isOpen ? 1 : 0,
        transition: reducedMotion ? 'none' : 'opacity 260ms cubic-bezier(0.2, 0.9, 0.2, 1)',
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close album cover"
        className="absolute top-5 right-5 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        onClick={(event) => event.stopPropagation()}
        className="lune-animated flex w-full max-w-[300px] flex-col items-center gap-5"
        style={{
          transform: isOpen ? 'scale(1)' : 'scale(0.9)',
          transition: reducedMotion
            ? 'none'
            : 'transform 360ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        <div className="flex w-full max-w-[min(300px,calc(100dvh-230px))] justify-center">
          <CoverArt
            coverUrl={track?.coverUrl ?? ''}
            trackKey={track?.id ?? ''}
            title={track?.title ?? ''}
            isPlaying={isPlaying}
            volume={volume}
            showVolumeRing={showVolumeRing}
            reducedMotion={reducedMotion}
            onVolumeChange={onVolumeChange}
          />
        </div>

        <div className="w-full text-center">
          <p
            dir={isRightToLeftText(track?.title ?? '') ? 'rtl' : 'ltr'}
            className={`font-display truncate text-xl text-white ${
              containsArabic(track?.title ?? '') ? 'font-display-arabic' : ''
            }`}
          >
            {track?.title}
          </p>
          <p
            dir={isRightToLeftText(track?.artist ?? '') ? 'rtl' : 'ltr'}
            className="mt-0.5 truncate text-sm text-white/65"
          >
            {track?.artist}
          </p>
        </div>

        <div className="w-full">{seekSlot}</div>

        <p className="text-xs text-white/45 [@media(max-height:500px)]:hidden">Drag up or down on cover for volume</p>
      </div>
    </div>
  )
}

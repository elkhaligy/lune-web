import { memo } from 'react'
import { SkipBack, SkipForward } from 'lucide-react'
import { EclipseButton } from '@/components/EclipseButton'

interface SongControlsProps {
  isPlaying: boolean
  sweepCount: number
  sweepDirection: -1 | 1
  reducedMotion: boolean
  size?: 'default' | 'compact'
  onPrevious: () => void
  onTogglePlay: () => void
  onNext: () => void
}

export const SongControls = memo(function SongControls({
  isPlaying,
  sweepCount,
  sweepDirection,
  reducedMotion,
  size = 'default',
  onPrevious,
  onTogglePlay,
  onNext,
}: SongControlsProps) {
  const isCompact = size === 'compact'
  const skipClass = isCompact ? 'h-10 w-10' : 'h-12 w-12'

  return (
    <div className={`flex items-center ${isCompact ? 'gap-3.5' : 'gap-5'}`}>
      <button
        type="button"
        onClick={onPrevious}
        aria-label="Previous song"
        className={`flex ${skipClass} cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/85 backdrop-blur-md transition-all duration-150 hover:scale-105 hover:bg-white/16 hover:text-white active:scale-95`}
      >
        <SkipBack className="h-5 w-5 fill-current" />
      </button>

      <EclipseButton
        isPlaying={isPlaying}
        sweepCount={sweepCount}
        sweepDirection={sweepDirection}
        reducedMotion={reducedMotion}
        size={size}
        onToggle={onTogglePlay}
      />

      <button
        type="button"
        onClick={onNext}
        aria-label="Next song"
        className={`flex ${skipClass} cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/85 backdrop-blur-md transition-all duration-150 hover:scale-105 hover:bg-white/16 hover:text-white active:scale-95`}
      >
        <SkipForward className="h-5 w-5 fill-current" />
      </button>
    </div>
  )
})

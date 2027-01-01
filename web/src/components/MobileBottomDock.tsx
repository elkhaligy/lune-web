import { memo } from 'react'
import { Languages, Repeat, SkipBack, SkipForward } from 'lucide-react'
import { EclipseButton } from '@/components/EclipseButton'

interface MobileBottomDockProps {
  isPlaying: boolean
  sweepCount: number
  sweepDirection: -1 | 1
  isLooping: boolean
  showTranslation: boolean
  isTimed: boolean
  reducedMotion: boolean
  onPrevious: () => void
  onTogglePlay: () => void
  onNext: () => void
  onToggleLoop: () => void
  onToggleTranslation: () => void
}

const LIQUID_PILL_CLASS =
  'flex h-[56px] items-center rounded-full bg-gradient-to-b from-white/[0.14] to-white/[0.06] px-2 backdrop-blur-2xl shadow-[0_12px_30px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.05)]'

/**
 * Modern Liquid Glass Split dock for mobile (`< lg`):
 * - Every capsule and the standalone Eclipse Moon orb share an exact `56px` height
 * - Left specular glass capsule: study toggles (Repeat line + Translate)
 * - Right group: specular Skip capsule (Previous + Next) beside the standalone
 *   `56px` Eclipse Moon orb for effortless right-thumb reach
 */
export const MobileBottomDock = memo(function MobileBottomDock({
  isPlaying,
  sweepCount,
  sweepDirection,
  isLooping,
  showTranslation,
  isTimed,
  reducedMotion,
  onPrevious,
  onTogglePlay,
  onNext,
  onToggleLoop,
  onToggleTranslation,
}: MobileBottomDockProps) {
  return (
    <div className="relative z-20 shrink-0 px-5 pt-2 pb-[max(20px,env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
        {/* Left Liquid Glass capsule: study toggles (exact 56px height) */}
        <div className={`${LIQUID_PILL_CLASS} gap-1`}>
          <button
            type="button"
            disabled={!isTimed}
            onClick={onToggleLoop}
            aria-label={isLooping ? 'Stop repeating line' : 'Repeat current line'}
            className={`flex h-11 w-10 min-[360px]:w-11 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-30 ${
              isLooping
                ? 'bg-white/20 text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Repeat className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={onToggleTranslation}
            aria-label={showTranslation ? 'Hide English translation' : 'Show English translation'}
            className={`flex h-11 w-10 min-[360px]:w-11 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60 ${
              showTranslation
                ? 'bg-white/20 text-white'
                : 'text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Languages className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Right playback group: Skip capsule (56px) + standalone Eclipse Moon orb (56px) */}
        <div className="flex items-center gap-2.5">
          <div className={`${LIQUID_PILL_CLASS} gap-1`}>
            <button
              type="button"
              onClick={onPrevious}
              aria-label="Previous song"
              className="flex h-11 w-10 min-[360px]:w-11 cursor-pointer items-center justify-center rounded-full text-white/85 outline-none transition-transform duration-150 hover:bg-white/10 hover:text-white active:scale-90 focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <SkipBack className="h-[18px] w-[18px] fill-current" />
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              className="flex h-11 w-10 min-[360px]:w-11 cursor-pointer items-center justify-center rounded-full text-white/85 outline-none transition-transform duration-150 hover:bg-white/10 hover:text-white active:scale-90 focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <SkipForward className="h-[18px] w-[18px] fill-current" />
            </button>
          </div>

          <EclipseButton
            isPlaying={isPlaying}
            sweepCount={sweepCount}
            sweepDirection={sweepDirection}
            reducedMotion={reducedMotion}
            size="compact"
            onToggle={onTogglePlay}
          />
        </div>
      </div>
    </div>
  )
})

import { memo } from 'react'
import { ChevronLeft, ChevronRight, Languages, Repeat } from 'lucide-react'

interface LineControlsProps {
  isTimed: boolean
  isLooping: boolean
  showTranslation: boolean
  onPreviousLine: () => void
  onNextLine: () => void
  onToggleLoop: () => void
  onToggleTranslation: () => void
}

/**
 * Desktop line & translation capsule matching Flutter's `LineControls`
 * (`line_controls.dart`): sits centered directly below `SongControls`.
 */
export const LineControls = memo(function LineControls({
  isTimed,
  isLooping,
  showTranslation,
  onPreviousLine,
  onNextLine,
  onToggleLoop,
  onToggleTranslation,
}: LineControlsProps) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.08] py-1 pr-1.5 pl-4 backdrop-blur-md">
      {isTimed && (
        <>
          <span className="mr-1.5 text-xs font-medium text-white/55 select-none">Line</span>
          <button
            type="button"
            onClick={onPreviousLine}
            aria-label="Previous line"
            title="Previous line"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/75 outline-none transition-colors hover:bg-white/14 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ChevronLeft className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label={isLooping ? 'Stop repeating line' : 'Repeat this line'}
            title={isLooping ? 'Stop repeating line' : 'Repeat this line'}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60 ${
              isLooping
                ? 'bg-white/24 text-white'
                : 'text-white/75 hover:bg-white/14 hover:text-white'
            }`}
          >
            <Repeat className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNextLine}
            aria-label="Next line"
            title="Next line"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/75 outline-none transition-colors hover:bg-white/14 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ChevronRight className="h-[18px] w-[18px]" />
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onToggleTranslation}
        aria-label={showTranslation ? 'Hide English translation' : 'Show English translation'}
        title={
          showTranslation
            ? 'Hide English (hover a line to peek)'
            : 'Show English under every line'
        }
        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60 ${
          showTranslation
            ? 'bg-white/24 text-white'
            : 'text-white/70 hover:bg-white/14 hover:text-white'
        }`}
      >
        <Languages className="h-4 w-4" />
      </button>
    </div>
  )
})

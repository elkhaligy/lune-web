import type { CSSProperties } from 'react'
import { Star, X } from 'lucide-react'
import { buildPanelGradient } from '@/components/panelGradient'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import type { CoverPalette } from '@/models/track'
import type { ActiveWordLookup } from '@/models/word'

interface WordCardProps {
  lookup: ActiveWordLookup
  isSavedInContext: boolean
  seenInSongsCount: number
  savedCount: number
  palette: CoverPalette
  onToggleSave: () => void
  onClose: () => void
}

/**
 * Floating word lookup card matching Flutter's `WordCard`:
 * Fixed width and reserved meaning/button height so its size never jumps when
 * the meaning arrives; animated 3-dot wave loader while fetching.
 */
export function WordCard({
  lookup,
  isSavedInContext,
  seenInSongsCount,
  savedCount,
  palette,
  onToggleSave,
  onClose,
}: WordCardProps) {
  const isSavedElsewhere = !isSavedInContext && seenInSongsCount > 0
  const buttonLabel = isSavedInContext
    ? 'Saved'
    : isSavedElsewhere
      ? 'Add this song'
      : 'Save word'
  const savedLabel =
    isSavedElsewhere
      ? `Already seen in ${seenInSongsCount} ${seenInSongsCount === 1 ? 'song' : 'songs'}`
      : savedCount === 0
        ? '\u00A0'
        : savedCount === 1
          ? '1 word saved'
          : `${savedCount} words saved`

  return (
    <>
      {/* Click-outside backdrop */}
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-30" />

      <div
        role="dialog"
        aria-label={`Meaning of ${lookup.word}`}
        className="lune-animated lune-word-card fixed z-40 rounded-[20px] px-4 pt-3 pb-3.5 text-white shadow-[0_20px_54px_rgba(0,0,0,0.65)] backdrop-blur-3xl backdrop-saturate-150"
        style={
          {
            background: buildPanelGradient(palette),
            '--card-x': `${lookup.anchor.x}px`,
            '--card-y': `${lookup.anchor.y}px`,
          } as CSSProperties
        }
      >
        {/* Header */}
        <div className="flex h-8 items-center justify-between gap-2">
          <p
            key={lookup.word}
            dir={isRightToLeftText(lookup.word) ? 'rtl' : 'ltr'}
            className={`font-display lune-animated truncate text-[21px] text-white ${
              containsArabic(lookup.word) ? 'font-display-arabic' : ''
            }`}
            style={{ animation: 'lune-word-fade-in 260ms cubic-bezier(0.2, 0.9, 0.2, 1)' }}
          >
            {lookup.word}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close word card"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/12 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fixed-height answer area so nothing jumps between loading and result */}
        <div className="mt-2 flex h-[112px] flex-col justify-between">
          {lookup.isLoading ? (
            <div className="flex flex-1 items-center justify-center gap-1.5" aria-label="Looking up word">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="lune-animated h-2 w-2 rounded-full bg-white/80"
                  style={{
                    animation: `lune-dot-wave 900ms ease-in-out ${dot * 150}ms infinite`,
                  }}
                />
              ))}
            </div>
          ) : lookup.error ? (
            <div
              key={`error-${lookup.error}`}
              role="alert"
              className="lune-animated flex flex-1 items-center justify-center text-center text-xs text-white/70"
              style={{ animation: 'lune-error-in 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both' }}
            >
              {lookup.error}
            </div>
          ) : (
            <div
              key={lookup.meaning ?? 'done'}
              className="lune-animated flex h-full flex-col justify-between"
              style={{ animation: 'lune-word-fade-in 280ms cubic-bezier(0.2, 0.9, 0.2, 1)' }}
            >
              <div className="min-w-0">
                <p className="line-clamp-2 text-[15px] leading-[1.3] font-medium text-white/85">
                  {lookup.meaning}
                </p>
                {(lookup.lemma || lookup.partOfSpeech || lookup.note) && (
                  <p className="mt-0.5 truncate text-[11.5px] text-white/55">
                    {[
                      lookup.lemma && lookup.lemma.toLowerCase() !== lookup.word.toLowerCase()
                        ? lookup.lemma
                        : '',
                      lookup.partOfSpeech ?? '',
                      lookup.note ?? '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onToggleSave}
                aria-label={isSavedInContext ? 'Remove from saved words' : buttonLabel}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-[#1A1030] transition-transform duration-150 hover:bg-white/92 active:scale-[0.98]"
              >
                <Star className={`h-4 w-4 ${isSavedInContext ? 'fill-[#1A1030]' : ''}`} />
                <span>{buttonLabel}</span>
              </button>
            </div>
          )}
        </div>

        <p className="mt-2 text-center text-[11px] font-medium text-white/55 tabular-nums">
          {savedLabel}
        </p>
      </div>
    </>
  )
}

import type { CSSProperties } from 'react'
import { BorderBeam } from 'border-beam'
import { Sparkles, Star, X } from 'lucide-react'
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
  reducedMotion: boolean
  onToggleSave: () => void
  onClose: () => void
}

const LABEL_CLASS = 'text-[10px] font-semibold tracking-wide uppercase'

/** One labelled answer: dots while it is on its way, then a soft fade in. */
function Answer({ label, text, lines }: { label?: string; text: string | null; lines: string }) {
  return (
    <div>
      {label && <p className={`${LABEL_CLASS} mb-0.5 text-white/45`}>{label}</p>}
      {text === null ? (
        <div className="flex h-5 items-center gap-1.5" aria-label="Looking up word">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="lune-animated h-1.5 w-1.5 rounded-full bg-white/80"
              style={{ animation: `lune-dot-wave 900ms ease-in-out ${dot * 150}ms infinite` }}
            />
          ))}
        </div>
      ) : (
        <p
          dir="auto"
          className={`lune-animated text-[15px] leading-[1.35] font-medium text-white/90 ${lines}`}
          style={{ animation: 'lune-word-fade-in 280ms cubic-bezier(0.2, 0.9, 0.2, 1)' }}
        >
          {text}
        </p>
      )}
    </div>
  )
}

/** The AI answer: a light travelling round its edge, shimmering while it thinks. */
function AiAnswer({
  text,
  detail,
  reducedMotion,
}: {
  text: string | null
  detail: string
  reducedMotion: boolean
}) {
  const isThinking = text === null
  return (
    <BorderBeam
      size="md"
      colorVariant="colorful"
      theme="dark"
      borderRadius={14}
      className="min-h-0 flex-1"
      strength={isThinking ? 1 : 0.7}
      duration={isThinking ? 1.6 : 3.2}
      active={!reducedMotion}
    >
      <div className="h-full rounded-[14px] bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10">
        <p className={`${LABEL_CLASS} mb-1 flex items-center gap-1.5`}>
          <Sparkles className="h-3 w-3 text-violet-300" />
          <span className={`lune-ai-text ${isThinking ? 'lune-ai-thinking' : ''}`}>
            {isThinking ? 'AI is reading the line…' : 'AI · In this song'}
          </span>
        </p>
        {isThinking ? (
          <div className="flex flex-col gap-1.5 py-1" aria-label="Looking up word">
            <span className="lune-ai-line w-11/12" />
            <span className="lune-ai-line w-3/5" />
          </div>
        ) : (
          <div
            key={text}
            className="lune-animated"
            style={{ animation: 'lune-ai-reveal 700ms cubic-bezier(0.2, 0.9, 0.2, 1) both' }}
          >
            <Answer text={text} lines="line-clamp-2" />
            {detail && (
              <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.4] text-white/55">{detail}</p>
            )}
          </div>
        )}
      </div>
    </BorderBeam>
  )
}

/** Desktop: a word higher than this has no room for the card above it. */
const CARD_ROOM_PX = 345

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
  reducedMotion,
  onToggleSave,
  onClose,
}: WordCardProps) {
  const isSavedElsewhere = !isSavedInContext && seenInSongsCount > 0
  const buttonLabel = isSavedInContext
    ? 'Saved'
    : isSavedElsewhere
      ? 'Add this song'
      : 'Save word'
  const shownMeaning = lookup.meaning ?? lookup.quickMeaning
  const detail = [
    lookup.lemma && lookup.lemma.toLowerCase() !== lookup.word.toLowerCase() ? lookup.lemma : '',
    lookup.partOfSpeech ?? '',
    lookup.note ?? '',
  ]
    .filter(Boolean)
    .join(' · ')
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
      <div
        role="dialog"
        aria-label={`Meaning of ${lookup.word}`}
        // Clicks inside the card must not reach the screen, which closes it.
        onClick={(event) => event.stopPropagation()}
        className={`lune-animated lune-word-card fixed z-40 rounded-[20px] px-4 pt-3 pb-3.5 text-white shadow-[0_20px_54px_rgba(0,0,0,0.65)] backdrop-blur-3xl backdrop-saturate-150 ${
          lookup.anchor.y < CARD_ROOM_PX ? 'lune-word-card-below' : ''
        }`}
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
            className="-mr-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/12 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fixed-height answer area so nothing jumps as each answer arrives */}
        <div key={lookup.word} className="mt-2.5 flex h-[224px] flex-col justify-between gap-3">
          {lookup.error ? (
            <div
              key={`error-${lookup.error}`}
              role="alert"
              className="lune-animated flex flex-1 items-center justify-center text-center text-xs text-white/70"
              style={{ animation: 'lune-error-in 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both' }}
            >
              {lookup.error}
            </div>
          ) : (
            <>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {(lookup.hasContextMeaning || !lookup.meaning) && (
                  <Answer label="Translation" text={lookup.quickMeaning} lines="line-clamp-1" />
                )}
                {lookup.hasContextMeaning ? (
                  <div className="mt-3 flex min-h-0 flex-1 flex-col">
                    <AiAnswer
                      text={lookup.meaning}
                      detail={detail}
                      reducedMotion={reducedMotion}
                    />
                  </div>
                ) : (
                  <>
                    {lookup.meaning && (
                      <Answer label="Meaning" text={lookup.meaning} lines="line-clamp-3" />
                    )}
                    {detail && <p className="mt-1 truncate text-[11.5px] text-white/55">{detail}</p>}
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={onToggleSave}
                disabled={!shownMeaning}
                aria-label={isSavedInContext ? 'Remove from saved words' : buttonLabel}
                className="flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-[#1A1030] transition-[transform,opacity] duration-150 hover:bg-white/92 active:scale-[0.98] disabled:cursor-default disabled:opacity-40"
              >
                <Star className={`h-4 w-4 ${isSavedInContext ? 'fill-[#1A1030]' : ''}`} />
                <span>{buttonLabel}</span>
              </button>
            </>
          )}
        </div>

        <p className="mt-2.5 text-center text-[11px] font-medium text-white/55 tabular-nums">
          {savedLabel}
        </p>
      </div>
    </>
  )
}

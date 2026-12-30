import { memo, useState } from 'react'
import { APP_MOTION } from '@/theme/tokens'

interface WordChipItem {
  readonly id: string
  readonly word: string
  readonly translation: string
  readonly lang: string
  readonly isRtl?: boolean
  readonly positionClass: string
  readonly floatDelay: string
  readonly floatDuration: string
  readonly parallaxDepth: number
}

const WORD_CHIPS: readonly WordChipItem[] = [
  {
    id: 'fleur',
    word: 'fleur',
    translation: 'flower',
    lang: 'fr',
    positionClass: 'left-4 top-[84px] -rotate-[7deg] sm:left-8 sm:top-[16%] sm:-rotate-[6deg]',
    floatDelay: '0s',
    floatDuration: '4.8s',
    parallaxDepth: 16,
  },
  {
    id: 'layl',
    word: 'ليل',
    translation: 'night',
    lang: 'ar',
    isRtl: true,
    positionClass: 'right-4 top-[88px] rotate-[7deg] sm:right-10 sm:top-[17%] sm:rotate-[7deg]',
    floatDelay: '-1.4s',
    floatDuration: '5.4s',
    parallaxDepth: 22,
  },
  {
    id: 'nebo',
    word: 'небо',
    translation: 'sky',
    lang: 'ru',
    positionClass: 'left-5 top-[168px] rotate-[5deg] sm:left-14 sm:top-[42%] sm:rotate-[5deg]',
    floatDelay: '-2.6s',
    floatDuration: '5.1s',
    parallaxDepth: 12,
  },
  {
    id: 'lumiere',
    word: 'lumière',
    translation: 'light',
    lang: 'fr',
    positionClass: 'right-4 top-[166px] -rotate-[6deg] sm:right-12 sm:top-[41%] sm:-rotate-[7deg]',
    floatDelay: '-3.5s',
    floatDuration: '4.5s',
    parallaxDepth: 18,
  },
]

interface FloatingWordChipsProps {
  /** Hide chips cleanly when moving into focused Spotify setup. */
  hidden?: boolean
  /** Normalized cursor position (-1..1) for layered depth parallax. */
  pointer?: { readonly x: number; readonly y: number }
  reducedMotion: boolean
}

/**
 * Interactive floating multi-language word chips with staggered levitation,
 * tactile 3D bottom lip (matching portfolio's LuneCover chips), cursor parallax,
 * and tap-to-flip translation.
 */
export const FloatingWordChips = memo(function FloatingWordChips({
  hidden = false,
  pointer = { x: 0, y: 0 },
  reducedMotion,
}: FloatingWordChipsProps) {
  const [flippedIds, setFlippedIds] = useState<Readonly<Record<string, boolean>>>({})

  const toggleChip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div
      aria-label="Interactive sample words"
      className="pointer-events-none fixed inset-x-0 top-0 z-20 mx-auto h-full max-w-4xl"
    >
      {WORD_CHIPS.map((chip) => {
        const isFlipped = Boolean(flippedIds[chip.id])
        const showArabic = Boolean(chip.isRtl && !isFlipped)
        const label = isFlipped ? chip.translation : chip.word
        const px = reducedMotion ? 0 : pointer.x * chip.parallaxDepth
        const py = reducedMotion ? 0 : pointer.y * (chip.parallaxDepth * 0.7)

        return (
          <div
            key={chip.id}
            style={{
              transform: `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`,
              transition: reducedMotion
                ? 'none'
                : 'transform 380ms cubic-bezier(0.2, 0.9, 0.2, 1)',
            }}
            className={`lune-animated absolute ${chip.positionClass}`}
          >
            <div
              className="lune-animated"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-chip-float ${chip.floatDuration} ease-in-out ${chip.floatDelay} infinite`,
              }}
            >
              <button
                type="button"
                tabIndex={hidden ? -1 : 0}
                aria-hidden={hidden}
                lang={isFlipped ? 'en' : chip.lang}
                dir={showArabic ? 'rtl' : 'ltr'}
                aria-pressed={isFlipped}
                aria-label={
                  isFlipped
                    ? `${chip.word} means ${chip.translation}. Tap to show original word.`
                    : `${chip.word}. Tap to translate to English.`
                }
                onClick={() => toggleChip(chip.id)}
                style={{
                  transition: reducedMotion
                    ? 'none'
                    : `transform 260ms ${APP_MOTION.wakingCurve}, background-color ${APP_MOTION.fastMs}ms ease-out, color ${APP_MOTION.fastMs}ms ease-out, border-color ${APP_MOTION.fastMs}ms ease-out, opacity 240ms ${APP_MOTION.settleCurve}`,
                }}
                className={[
                  'cursor-pointer select-none rounded-[12px] border border-b-[3px] px-3 py-1.5 text-[11.5px] font-extrabold shadow-[0_12px_28px_rgba(0,0,0,0.42)] backdrop-blur-md active:translate-y-[1px] sm:rounded-[13px] sm:px-3.5 sm:py-1.5 sm:text-[13px]',
                  showArabic ? 'font-display-arabic' : 'tracking-[-0.01em]',
                  isFlipped
                    ? 'border-white border-b-white/80 bg-white/95 text-[#1A1030]'
                    : 'border-white/18 border-b-white/28 bg-[#120C24]/58 text-white/94 hover:scale-[1.08] hover:border-white/40 hover:bg-white/16',
                  hidden
                    ? 'pointer-events-none scale-90 opacity-0'
                    : 'pointer-events-auto opacity-100',
                ].join(' ')}
              >
                {label}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
})

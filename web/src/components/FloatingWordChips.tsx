import { memo, useState } from 'react'
import { APP_MOTION } from '@/theme/tokens'

interface WordChipItem {
  readonly id: string
  readonly word: string
  readonly translation: string
  readonly lang: string
  readonly isRtl?: boolean
  readonly isLower?: boolean
  readonly positionClass: string
}

const WORD_CHIPS: readonly WordChipItem[] = [
  {
    id: 'fleur',
    word: 'fleur',
    translation: 'flower',
    lang: 'fr',
    positionClass: 'left-4 top-[84px] -rotate-[7deg] sm:left-8 sm:top-[16%] sm:-rotate-[6deg]',
  },
  {
    id: 'layl',
    word: 'ليل',
    translation: 'night',
    lang: 'ar',
    isRtl: true,
    positionClass: 'right-4 top-[88px] rotate-[7deg] sm:right-10 sm:top-[17%] sm:rotate-[7deg]',
  },
  {
    id: 'nebo',
    word: 'небо',
    translation: 'sky',
    lang: 'ru',
    isLower: true,
    positionClass: 'left-5 top-[154px] rotate-[5deg] sm:left-14 sm:top-[42%] sm:rotate-[5deg]',
  },
  {
    id: 'lumiere',
    word: 'lumière',
    translation: 'light',
    lang: 'fr',
    isLower: true,
    positionClass: 'right-4 top-[152px] -rotate-[6deg] sm:right-12 sm:top-[41%] sm:-rotate-[7deg]',
  },
]

interface FloatingWordChipsProps {
  /** On narrow viewports, gently tuck the lower pair when the setup guide opens. */
  tuckLowerMobile: boolean
  reducedMotion: boolean
}

/**
 * Interactive floating multi-language word chips adapted from Lune's landing page
 * into Lune's monochrome night-glass aesthetic. Tap any chip to flip between the
 * original word and its English meaning.
 */
export const FloatingWordChips = memo(function FloatingWordChips({
  tuckLowerMobile,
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
        const hiddenOnMobile = Boolean(chip.isLower && tuckLowerMobile)

        return (
          <button
            key={chip.id}
            type="button"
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
                : `transform 240ms ${APP_MOTION.wakingCurve}, background-color ${APP_MOTION.fastMs}ms ease-out, color ${APP_MOTION.fastMs}ms ease-out, border-color ${APP_MOTION.fastMs}ms ease-out, opacity 220ms ${APP_MOTION.settleCurve}`,
            }}
            className={[
              'pointer-events-auto absolute cursor-pointer select-none rounded-[12px] border px-2.5 py-1.5 text-[11.5px] font-extrabold shadow-[0_10px_26px_rgba(0,0,0,0.36)] backdrop-blur-md sm:rounded-[13px] sm:px-3.5 sm:py-1.5 sm:text-[13px]',
              showArabic ? 'font-display-arabic' : 'tracking-[-0.01em]',
              isFlipped
                ? 'border-white bg-white/95 text-[#1A1030]'
                : 'border-white/15 bg-[#120C24]/50 text-white/92 hover:scale-[1.06] hover:border-white/35 hover:bg-white/16',
              hiddenOnMobile
                ? 'max-sm:pointer-events-none max-sm:scale-85 max-sm:opacity-0'
                : 'opacity-100',
              chip.positionClass,
            ].join(' ')}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
})

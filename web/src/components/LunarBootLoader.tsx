import { useEffect, useState } from 'react'

interface LunarBootLoaderProps {
  /** True once auth & session hydration has completed underneath the curtain. */
  ready: boolean
  reducedMotion: boolean
  onDone: () => void
}

const MIN_SHOW_MS = 1180
const WIPE_DURATION_MS = 680

const WHISPER_WORDS = [
  { text: 'sous la lune', lang: 'fr', delay: '140ms' },
  { text: '·', lang: 'en', delay: '320ms', muted: true },
  { text: 'يا ليل', lang: 'ar', rtl: true, delay: '380ms' },
  { text: '·', lang: 'en', delay: '560ms', muted: true },
  { text: 'небо', lang: 'ru', delay: '620ms' },
] as const

/**
 * Choreographed Lunar Eclipse Preloader inspired by Shehab's portfolio `Preloader`:
 * 1. Dark lunar disc glides into eclipse alignment with a diamond-ring flare + corona wave.
 * 2. Multilingual lyric whisper lights up word-by-word over a luminous silver beam.
 * 3. Once the app underneath is ready, the obsidian curtain wipes upward on an expo curve.
 */
export function LunarBootLoader({ ready, reducedMotion, onDone }: LunarBootLoaderProps) {
  const [minElapsed, setMinElapsed] = useState(false)
  const [wiping, setWiping] = useState(false)

  useEffect(() => {
    if (reducedMotion) {
      if (ready) onDone()
      return
    }
    const timer = setTimeout(() => setMinElapsed(true), MIN_SHOW_MS)
    return () => clearTimeout(timer)
  }, [reducedMotion, ready, onDone])

  useEffect(() => {
    if (reducedMotion || !ready || !minElapsed) return
    setWiping(true)
    const doneTimer = setTimeout(onDone, WIPE_DURATION_MS)
    return () => clearTimeout(doneTimer)
  }, [ready, minElapsed, reducedMotion, onDone])

  return (
    <div
      role="status"
      aria-label="Loading Lune"
      style={{
        clipPath: wiping ? 'inset(0 0 100% 0)' : 'inset(0 0 0% 0)',
        transition: reducedMotion
          ? 'none'
          : `clip-path ${WIPE_DURATION_MS}ms cubic-bezier(0.85, 0, 0.15, 1)`,
      }}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-[#080510] text-white"
    >
      {/* Subtle deep indigo nebula behind the eclipse */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(56% 52% at 50% 44%, rgba(114, 78, 212, 0.28) 0%, rgba(44, 24, 96, 0.12) 45%, transparent 74%)',
        }}
      />

      {/* Eclipse alignment assembly */}
      <div className="relative flex h-32 w-32 items-center justify-center">
        {/* Expanding corona wave */}
        <div
          aria-hidden="true"
          className="lune-animated absolute inset-1 rounded-full border border-white/25"
          style={{
            animation: reducedMotion
              ? 'none'
              : 'lune-corona-expand 1.35s cubic-bezier(0.2, 0.85, 0.2, 1) 0.42s infinite',
          }}
        />

        {/* Orbiting luminous corona filament */}
        <div
          aria-hidden="true"
          className="lune-animated absolute inset-0 rounded-full"
          style={{
            background:
              'conic-gradient(from 200deg, rgba(255,255,255,0.92) 0deg, rgba(212,194,255,0.48) 56deg, rgba(255,255,255,0.03) 140deg, transparent 275deg, rgba(255,255,255,0.22) 360deg)',
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))',
            animation: reducedMotion
              ? 'none'
              : 'lune-eclipse-orbit 1.8s cubic-bezier(0.45, 0.15, 0.45, 0.85) infinite',
          }}
        />

        {/* Glowing silver-ivory lunar disc */}
        <div
          aria-hidden="true"
          className="relative h-[74px] w-[74px] overflow-hidden rounded-full shadow-[0_0_46px_rgba(232,222,255,0.58)]"
          style={{
            background:
              'radial-gradient(circle at 30% 30%, #FFFFFF 0%, #EFE9FF 55%, #C6B6EC 100%)',
          }}
        >
          {/* Gliding dark eclipse shadow */}
          <div
            className="lune-animated absolute inset-0 rounded-full bg-[#080510]"
            style={{
              boxShadow: 'inset 0 0 14px rgba(154, 124, 240, 0.25)',
              animation: reducedMotion
                ? 'none'
                : 'lune-eclipse-glide 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          />
        </div>

        {/* Diamond-ring star flare at the left crescent cusp */}
        <div
          aria-hidden="true"
          className="lune-animated pointer-events-none absolute left-[24px] top-[52px] h-6 w-6"
          style={{
            animation: reducedMotion
              ? 'none'
              : 'lune-diamond-flare 1.15s cubic-bezier(0.2, 0.9, 0.2, 1) forwards',
          }}
        >
          <span className="absolute left-1/2 top-0 h-full w-[1.5px] -translate-x-1/2 bg-gradient-to-b from-transparent via-white to-transparent" />
          <span className="absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 bg-gradient-to-r from-transparent via-white to-transparent" />
          <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_16px_4px_rgba(255,255,255,0.95)]" />
        </div>
      </div>

      {/* Wordmark + singing multilingual whisper */}
      <div className="mt-6 flex flex-col items-center">
        <span
          className="font-display lune-animated text-[24px] tracking-[-0.03em] text-white"
          style={{
            animation: reducedMotion
              ? 'none'
              : 'lune-stage-rise 420ms cubic-bezier(0.2, 0.9, 0.2, 1) 80ms both',
          }}
        >
          lune
        </span>

        <div className="mt-2 flex items-center gap-2 text-xs font-semibold tracking-wide">
          {WHISPER_WORDS.map((word, index) => (
            <span
              key={index}
              lang={word.lang}
              dir={'rtl' in word && word.rtl ? 'rtl' : 'ltr'}
              className={[
                'lune-animated inline-block',
                'rtl' in word && word.rtl ? 'font-display-arabic text-[13px]' : '',
                'muted' in word && word.muted ? 'text-white/30' : 'text-white/85',
              ].join(' ')}
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-boot-word 620ms cubic-bezier(0.2, 0.9, 0.2, 1) ${word.delay} both`,
              }}
            >
              {word.text}
            </span>
          ))}
        </div>

        {/* Hair-thin luminous progress beam */}
        <div className="mt-5 h-[2px] w-40 overflow-hidden rounded-full bg-white/12">
          <div
            className="lune-animated h-full w-full origin-left rounded-full"
            style={{
              background:
                'linear-gradient(90deg, rgba(164,132,255,0.5) 0%, #FFFFFF 65%, #D7C5FF 100%)',
              boxShadow: '0 0 12px rgba(255, 255, 255, 0.75)',
              animation: reducedMotion
                ? 'none'
                : 'lune-boot-beam 1.05s cubic-bezier(0.4, 0, 0.2, 1) forwards',
            }}
          />
        </div>
      </div>
    </div>
  )
}

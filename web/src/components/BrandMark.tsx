import { memo, useEffect, useId, useRef, useState } from 'react'

interface EclipseMarkProps {
  songId?: string
  size?: number
  reducedMotion?: boolean
}

/**
 * Exact web port of Flutter's `EclipseMark` (`eclipse_mark.dart`):
 * A pure white lunar crescent on the `26 18 84 84` grid with a soft breathing
 * outer halo (`3s`) and subtle moon surface sheen. On a new song or pointer
 * hover, the shadow orbits 360° around the moon disc (`1400ms settle`).
 */
export const EclipseMark = memo(function EclipseMark({
  songId = '',
  size = 30,
  reducedMotion = false,
}: EclipseMarkProps) {
  const id = useId()
  const maskId = `eclipse-mark-mask-${id}`
  const haloFilterId = `eclipse-mark-halo-${id}`
  const moonGradId = `eclipse-mark-grad-${id}`

  const [turnCount, setTurnCount] = useState(0)
  const prevSongRef = useRef(songId)
  const isTurningRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const triggerTurn = () => {
    if (reducedMotion || isTurningRef.current) return
    isTurningRef.current = true
    setTurnCount((count) => count + 1)
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      isTurningRef.current = false
      timerRef.current = null
    }, 1420)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (songId && songId !== prevSongRef.current) {
      prevSongRef.current = songId
      triggerTurn()
    }
  }, [songId])

  return (
    <span
      onMouseEnter={triggerTurn}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="26 18 84 84"
        width={size}
        height={size}
        className="overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id={haloFilterId} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="8" />
          </filter>

          {/* Subtle pearlescent moon surface shading */}
          <radialGradient id={moonGradId} cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="72%" stopColor="#F5F3FA" />
            <stop offset="100%" stopColor="#E4E0F0" />
          </radialGradient>

          {/* Cutout shadow that orbits around the disc center `(68, 60)` */}
          <mask id={maskId} maskUnits="userSpaceOnUse" x="-10" y="-10" width="156" height="156">
            <rect x="-10" y="-10" width="156" height="156" fill="#FFFFFF" />
            <g
              key={turnCount}
              style={{
                transformOrigin: '68px 60px',
                animation:
                  turnCount > 0 && !reducedMotion
                    ? 'lune-logo-turn 1400ms cubic-bezier(0.2, 0.9, 0.2, 1)'
                    : 'none',
              }}
            >
              <circle cx="60" cy="68" r="31" fill="#000000" />
            </g>
          </mask>
        </defs>

        {/* Masked group: breathing halo + moon disc + subtle lunar maria */}
        <g mask={`url(#${maskId})`}>
          <circle
            cx="68"
            cy="60"
            r="34"
            fill="#FFFFFF"
            filter={`url(#${haloFilterId})`}
            className="lune-animated"
            style={{
              opacity: reducedMotion ? 0.35 : undefined,
              animation: reducedMotion ? 'none' : 'lune-mark-glow 3s ease-in-out infinite',
            }}
          />
          <circle cx="68" cy="60" r="34" fill={`url(#${moonGradId})`} />
          {/* Whisper-subtle lunar maria spots on the lit crescent */}
          <circle cx="81" cy="44" r="7" fill="#1A1030" opacity="0.06" />
          <circle cx="91" cy="57" r="4.5" fill="#1A1030" opacity="0.05" />
          <circle cx="72" cy="34" r="3.5" fill="#1A1030" opacity="0.045" />
        </g>
      </svg>
    </span>
  )
})

interface BrandMarkProps {
  songId?: string
  size?: number
  reducedMotion?: boolean
  showName?: boolean
}

/**
 * Exact web port of Flutter's `BrandMark` (`brand_mark.dart`):
 * The `EclipseMark` crescent moon beside lowercase `lune`.
 */
export const BrandMark = memo(function BrandMark({
  songId = '',
  size = 30,
  reducedMotion = false,
  showName = true,
}: BrandMarkProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <EclipseMark songId={songId} size={size} reducedMotion={reducedMotion} />
      {showName && (
        <span className="font-display text-[17px] leading-none text-white">lune</span>
      )}
    </div>
  )
})

import { memo, useEffect, useId, useRef, useState } from 'react'

interface EclipseMarkProps {
  songId?: string
  size?: number
  reducedMotion?: boolean
}

/**
 * The loading screen's eclipse in miniature: a thin crescent, a soft halo and a
 * twinkling star flare. On a new song or pointer hover, the shadow orbits 360°
 * around the moon disc (`1400ms settle`).
 */
export const EclipseMark = memo(function EclipseMark({
  songId = '',
  size = 30,
  reducedMotion = false,
}: EclipseMarkProps) {
  const id = useId()
  const clipId = `eclipse-mark-clip-${id}`
  const moonGradId = `eclipse-mark-grad-${id}`
  const rayXId = `eclipse-mark-ray-x-${id}`
  const rayYId = `eclipse-mark-ray-y-${id}`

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

  // The shadow and the flare turn together, so the flare stays on the lit limb.
  const turnStyle = {
    transformOrigin: '68px 60px',
    animation:
      turnCount > 0 && !reducedMotion
        ? 'lune-logo-turn 1400ms cubic-bezier(0.2, 0.9, 0.2, 1)'
        : 'none',
  }

  return (
    <span
      onMouseEnter={triggerTurn}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      {/* Soft halo around the whole disc */}
      <span
        aria-hidden="true"
        className="absolute rounded-full"
        style={{
          inset: size * 0.05,
          boxShadow: `0 0 ${size * 0.6}px rgba(232, 222, 255, 0.58)`,
        }}
      />
      <svg
        viewBox="30.2 22.2 75.6 75.6"
        width={size}
        height={size}
        className="relative overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={moonGradId} cx="30%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#EFE9FF" />
            <stop offset="100%" stopColor="#C6B6EC" />
          </radialGradient>
          <clipPath id={clipId}>
            <circle cx="68" cy="60" r="34" />
          </clipPath>
          <linearGradient id={rayXId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={rayYId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Moon disc with the dark shadow leaving a thin crescent */}
        <g clipPath={`url(#${clipId})`}>
          <circle cx="68" cy="60" r="34" fill={`url(#${moonGradId})`} />
          <g key={turnCount} style={turnStyle}>
            <circle cx="76.3" cy="57.7" r="33.7" fill="#0B0716" />
          </g>
        </g>

        {/* Diamond-ring star flare on the crescent */}
        <g key={turnCount} style={turnStyle}>
          <g
            className="lune-animated"
            style={{
              transformOrigin: '42.3px 60px',
              animation: reducedMotion ? 'none' : 'lune-mark-flare 3s ease-in-out infinite',
            }}
          >
            <rect x="41.2" y="49" width="2.2" height="22" fill={`url(#${rayYId})`} />
            <rect x="31.3" y="58.9" width="22" height="2.2" fill={`url(#${rayXId})`} />
            <circle
              cx="42.3"
              cy="60"
              r="3.6"
              fill="#FFFFFF"
              style={{ filter: 'drop-shadow(0 0 2px #FFFFFF)' }}
            />
          </g>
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

import { useId } from 'react'

interface EclipseButtonProps {
  isPlaying: boolean
  sweepCount: number
  sweepDirection: -1 | 1
  reducedMotion: boolean
  size?: 'default' | 'compact'
  onToggle: () => void
}

/**
 * Play or pause, drawn as Lune's moon:
 * - Full and glowing with sculpted lunar maria, soft craters, and 3D limb
 *   shading while playing
 * - Eclipsed to a crescent with a soft corona rim while paused
 * - Directional umbra sweep when skipping, with play/pause glyphs inverting
 *   cleanly across both the resting crescent and the sweeping shadow
 */
export function EclipseButton({
  isPlaying,
  sweepCount,
  sweepDirection,
  reducedMotion,
  size = 'default',
  onToggle,
}: EclipseButtonProps) {
  const id = useId()
  const moonClipId = `moon-clip-${id}`
  const umbraClipId = `umbra-clip-${id}`
  const surfaceGradId = `moon-surface-${id}`
  const mareGradId = `moon-mare-${id}`
  const craterGradId = `moon-crater-${id}`
  const rimGradId = `moon-rim-${id}`
  const dimClass = size === 'compact' ? 'h-[56px] w-[56px]' : 'h-[68px] w-[68px]'

  const umbraCx = isPlaying ? -42 : 42.8
  const umbraCy = isPlaying ? 34 : 30.6
  const showSweep = sweepCount > 0 && !reducedMotion
  const sweepAnim = `${sweepDirection === 1 ? 'lune-sweep-right' : 'lune-sweep-left'} 700ms ease-in-out forwards`

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isPlaying ? 'Pause' : 'Play'}
      className={`group relative flex ${dimClass} cursor-pointer items-center justify-center rounded-full outline-none transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0716]`}
      style={{
        animation:
          isPlaying && !reducedMotion ? 'lune-moon-breath 3s ease-in-out infinite' : 'none',
      }}
    >
      <svg viewBox="0 0 68 68" className={`${dimClass} overflow-visible`}>
        <defs>
          <clipPath id={moonClipId}>
            <circle cx="34" cy="34" r="34" />
          </clipPath>

          {/* 3D lunar sphere shading (bright sunlit upper-left -> cool silver limb) */}
          <radialGradient id={surfaceGradId} cx="32%" cy="28%" r="74%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="56%" stopColor="#F5F2FB" />
            <stop offset="84%" stopColor="#DFD8EE" />
            <stop offset="100%" stopColor="#C3B8DB" />
          </radialGradient>

          {/* Soft organic lunar maria (seas) gradient */}
          <radialGradient id={mareGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#261B44" stopOpacity="0.16" />
            <stop offset="55%" stopColor="#261B44" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#261B44" stopOpacity="0" />
          </radialGradient>

          {/* Sculpted shallow crater bowl shading (darker upper-left wall -> bright floor) */}
          <radialGradient id={craterGradId} cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#261B44" stopOpacity="0.15" />
            <stop offset="68%" stopColor="#261B44" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.18" />
          </radialGradient>

          {/* Soft inner lunar limb sheen */}
          <radialGradient id={rimGradId} cx="50%" cy="50%" r="50%">
            <stop offset="80%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="94%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.85" />
          </radialGradient>

          {/* Both the resting umbra AND the active skip sweep live inside the
              same clipPath so the white glyph inverts cleanly across both! */}
          <clipPath id={umbraClipId}>
            <circle
              cx={umbraCx}
              cy={umbraCy}
              r="34"
              style={{
                transition: reducedMotion
                  ? 'none'
                  : 'cx 300ms cubic-bezier(0.2, 0.9, 0.2, 1), cy 300ms cubic-bezier(0.2, 0.9, 0.2, 1)',
              }}
            />
            {showSweep && (
              <circle
                key={`clip-sweep-${sweepCount}`}
                cx="34"
                cy="34"
                r="34"
                style={{ animation: sweepAnim }}
              />
            )}
          </clipPath>
        </defs>

        <g clipPath={`url(#${moonClipId})`}>
          {/* Full moon sphere */}
          <circle cx="34" cy="34" r="34" fill={`url(#${surfaceGradId})`} />

          {/* Feathered lunar maria positioned around the perimeter so the center glyph stays crisp */}
          <g pointerEvents="none">
            <ellipse
              cx="16"
              cy="20"
              rx="14"
              ry="11"
              transform="rotate(-22 16 20)"
              fill={`url(#${mareGradId})`}
            />
            <ellipse
              cx="50"
              cy="22"
              rx="12"
              ry="9.5"
              transform="rotate(18 50 22)"
              fill={`url(#${mareGradId})`}
            />
            <ellipse
              cx="45"
              cy="50"
              rx="14"
              ry="11"
              transform="rotate(-14 45 50)"
              fill={`url(#${mareGradId})`}
            />
            <ellipse
              cx="18"
              cy="48"
              rx="10"
              ry="8"
              transform="rotate(24 18 48)"
              fill={`url(#${mareGradId})`}
            />

            {/* Sculpted craters with subtle sunlit lower-right rims */}
            <g>
              <circle cx="21" cy="14" r="4.2" fill={`url(#${craterGradId})`} />
              <circle cx="13" cy="34" r="3.2" fill={`url(#${craterGradId})`} />
              <circle cx="54" cy="36" r="4.6" fill={`url(#${craterGradId})`} />
              <circle cx="48" cy="15" r="2.8" fill={`url(#${craterGradId})`} />
              <circle cx="39" cy="54" r="3.8" fill={`url(#${craterGradId})`} />
              <circle cx="23" cy="53" r="2.6" fill={`url(#${craterGradId})`} />
            </g>
          </g>

          {/* Subtle luminous limb highlight */}
          <circle cx="34" cy="34" r="34" fill={`url(#${rimGradId})`} />

          {/* Resting crescent umbra with soft eclipse corona edge */}
          <circle
            cx={umbraCx}
            cy={umbraCy}
            r="34"
            fill="#000000"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
            style={{
              transition: reducedMotion
                ? 'none'
                : 'cx 300ms cubic-bezier(0.2, 0.9, 0.2, 1), cy 300ms cubic-bezier(0.2, 0.9, 0.2, 1)',
            }}
          />

          {/* Skip sweep shadow */}
          {showSweep && (
            <circle
              key={`fill-sweep-${sweepCount}`}
              cx="34"
              cy="34"
              r="34"
              fill="#000000"
              style={{ animation: sweepAnim }}
            />
          )}

          {/* Dark ink symbol on the lit moon */}
          <MoonGlyph isPlaying={isPlaying} color="#1A1030" reducedMotion={reducedMotion} />

          {/* White symbol inside whichever shadow covers it (resting OR sweeping) */}
          <g clipPath={`url(#${umbraClipId})`}>
            <MoonGlyph isPlaying={isPlaying} color="#FFFFFF" reducedMotion={reducedMotion} />
          </g>
        </g>
      </svg>
    </button>
  )
}

function MoonGlyph({
  isPlaying,
  color,
  reducedMotion,
}: {
  isPlaying: boolean
  color: string
  reducedMotion: boolean
}) {
  const transition = reducedMotion
    ? 'none'
    : 'opacity 260ms cubic-bezier(0.2, 0.9, 0.2, 1), transform 260ms cubic-bezier(0.2, 0.9, 0.2, 1)'

  return (
    <g>
      {/* Pause bars */}
      <g
        style={{
          transformOrigin: '34px 34px',
          opacity: isPlaying ? 1 : 0,
          transform: isPlaying ? 'scale(1)' : 'scale(0.6)',
          transition,
        }}
      >
        <rect x="24.5" y="21.5" width="6.5" height="25" rx="3.2" fill={color} />
        <rect x="37" y="21.5" width="6.5" height="25" rx="3.2" fill={color} />
      </g>

      {/* Play triangle */}
      <g
        style={{
          transformOrigin: '34px 34px',
          opacity: isPlaying ? 0 : 1,
          transform: isPlaying ? 'scale(0.6)' : 'scale(1)',
          transition,
        }}
      >
        <path
          d="M27 21.8C27 20.1 28.9 19.1 30.3 20L46.8 31.1C48.1 31.9 48.1 33.8 46.8 34.6L30.3 45.7C28.9 46.6 27 45.6 27 43.9V21.8Z"
          fill={color}
        />
      </g>
    </g>
  )
}

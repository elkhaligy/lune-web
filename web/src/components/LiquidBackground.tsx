import { memo, useEffect, useRef, useState } from 'react'
import { rgbToCss, type CoverPalette } from '@/models/track'

interface LiquidBackgroundProps {
  palette: CoverPalette
  reducedMotion: boolean
}

function paletteKey(palette: CoverPalette): string {
  return palette.map((c) => `${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)}`).join('|')
}

const ORB_ANIMATIONS = [
  'lune-liquid-0 60s linear infinite',
  'lune-liquid-1 60s linear infinite',
  'lune-liquid-2 60s linear infinite',
  'lune-liquid-3 60s linear infinite',
] as const

/**
 * Tiny static 128x128 noise tile (rasterized once by the browser and repeated,
 * matching Flutter's `grain.dart` without recompositing a fullscreen SVG filter).
 */
const GRAIN_TILE_URL = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='128' height='128' filter='url(%23n)' opacity='0.5'/></svg>`,
)}")`

function LiquidLayer({
  palette,
  reducedMotion,
}: {
  palette: CoverPalette
  reducedMotion: boolean
}) {
  return (
    <div className="absolute inset-0 isolate bg-[#0B0716]">
      {/* Base ambient tint matching LiquidPainter's `_baseAlpha = 0.33` of colors[1] */}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: rgbToCss(palette[1], 0.33) }}
      />

      {/* Four drifting radial light fields with exact LiquidPainter screen blending.
          Uses `closest-side` (not default `farthest-corner`) and no `rounded-full`
          clipping so each field fades smoothly to 0 alpha well before its box edge. */}
      {palette.map((color, index) => (
        <div
          key={index}
          className="lune-animated absolute mix-blend-screen will-change-transform"
          style={{
            top: 'calc(50% - 42vmax)',
            left: 'calc(50% - 42vmax)',
            width: '84vmax',
            height: '84vmax',
            background: `radial-gradient(closest-side, ${rgbToCss(color, 0.67)} 0%, ${rgbToCss(color, 0.30)} 50%, ${rgbToCss(color, 0)} 100%)`,
            animation: reducedMotion ? 'none' : ORB_ANIMATIONS[index],
          }}
        />
      ))}
    </div>
  )
}

/**
 * Exact web port of Lune's `CoverBackground` + `LiquidPainter`:
 * - Night base (`#0B0716`)
 * - 4 cover-sampled radial fields drifting on seamless 60s Lissajous paths
 *   with `screen` blending and `700ms` cross-fade on new tracks
 * - Static 128x128 tiled grain + horizontal readability scrim
 */
export const LiquidBackground = memo(function LiquidBackground({
  palette,
  reducedMotion,
}: LiquidBackgroundProps) {
  const nextKey = paletteKey(palette)
  const [current, setCurrent] = useState({ key: nextKey, palette })
  const [previous, setPrevious] = useState<{ key: string; palette: CoverPalette } | null>(null)
  const [fadingIn, setFadingIn] = useState(false)

  const currentRef = useRef(current)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (nextKey === currentRef.current.key) return
    const outgoing = currentRef.current
    const incoming = { key: nextKey, palette }
    currentRef.current = incoming

    setPrevious(outgoing)
    setCurrent(incoming)
    setFadingIn(true)

    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      setPrevious(null)
      setFadingIn(false)
    }, 750)
  }, [nextKey, palette])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B0716]"
    >
      {/* Outgoing song's liquid colors during 700ms cross-fade */}
      {previous && (
        <div className="absolute inset-0">
          <LiquidLayer palette={previous.palette} reducedMotion={reducedMotion} />
        </div>
      )}

      {/* Current song's liquid colors */}
      <div
        key={current.key}
        className="lune-animated absolute inset-0"
        style={{
          animation:
            fadingIn && !reducedMotion
              ? 'lune-bg-fade-in 700ms cubic-bezier(0.2, 0.9, 0.2, 1) forwards'
              : 'none',
        }}
      >
        <LiquidLayer palette={current.palette} reducedMotion={reducedMotion} />
      </div>

      {/* Static 128x128 tiled grain to break up soft gradient banding */}
      <div
        className="absolute inset-0 opacity-[0.06] mix-blend-overlay"
        style={{ backgroundImage: GRAIN_TILE_URL, backgroundRepeat: 'repeat' }}
      />

      {/* Horizontal readability scrim (exact AppColors.scrim stops) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,7,22,0.66) 0%, rgba(11,7,22,0.32) 50%, rgba(11,7,22,0.58) 100%)',
        }}
      />
    </div>
  )
})

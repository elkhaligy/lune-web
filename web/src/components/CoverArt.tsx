import {
  memo,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react'

interface CoverArtProps {
  coverUrl: string
  trackKey: string
  title: string
  isPlaying: boolean
  volume: number
  showVolumeRing: boolean
  reducedMotion: boolean
  onVolumeChange: (delta: number) => void
}

interface CoverEntry {
  key: string
  url: string
  title: string
}

const CHANGE_PER_DRAG_PIXEL = 0.005

function CoverSleeve({ entry }: { entry: CoverEntry }) {
  return (
    <div className="h-full w-full overflow-hidden rounded-[14px] shadow-[0_30px_60px_-12px_rgba(0,0,0,0.55)]">
      {entry.url ? (
        <img
          src={entry.url}
          alt={entry.title ? `Album cover for ${entry.title}` : 'Album cover'}
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-white/10">
          <div className="h-24 w-24 rounded-full bg-white/20" />
        </div>
      )}
    </div>
  )
}

/**
 * Album cover matching Flutter's `CoverArt` + `_DepthChange` + `VolumeRing`:
 * - Shrinks gently while paused (`0.88`) and leans toward the pointer while playing
 * - On song change, the new sleeve comes forward from `scale(1.12)` + `8px` blur
 *   as the old sleeve steps back to `scale(0.86)` + `8px` blur over `700ms`
 * - Scroll wheel OR vertical drag adjusts volume, tracing an outer rounded-square
 *   ring (`-12px` outside the cover) + floating `%` pill
 */
export const CoverArt = memo(function CoverArt({
  coverUrl,
  trackKey,
  title,
  isPlaying,
  volume,
  showVolumeRing,
  reducedMotion,
  onVolumeChange,
}: CoverArtProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })
  const [current, setCurrent] = useState<CoverEntry>({ key: trackKey, url: coverUrl, title })
  const [previous, setPrevious] = useState<CoverEntry | null>(null)
  const [transitioning, setTransitioning] = useState(false)

  const currentRef = useRef(current)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragYRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (trackKey === currentRef.current.key && coverUrl === currentRef.current.url) return
    const outgoing = currentRef.current
    const incoming: CoverEntry = { key: trackKey, url: coverUrl, title }
    currentRef.current = incoming

    setPrevious(outgoing)
    setCurrent(incoming)
    setTransitioning(true)

    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      setPrevious(null)
      setTransitioning(false)
    }, 740)
  }, [trackKey, coverUrl, title])

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || !isPlaying) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    setTilt({ rx: y * 9, ry: -x * 9 })
  }

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 })
  }

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    const delta = event.deltaY < 0 ? 0.05 : -0.05
    onVolumeChange(delta)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragYRef.current = event.clientY
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragYRef.current === null) return
    const dy = dragYRef.current - event.clientY
    if (Math.abs(dy) < 2) return
    dragYRef.current = event.clientY
    onVolumeChange(dy * CHANGE_PER_DRAG_PIXEL)
  }

  const handlePointerUp = () => {
    dragYRef.current = null
  }

  const scale = isPlaying ? 1 : 0.88
  const clampedVolume = Math.max(0, Math.min(1, volume))
  const percent = Math.round(clampedVolume * 100)

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title="Scroll or drag vertically to adjust volume"
      className="relative aspect-square w-full max-w-[340px] cursor-ns-resize touch-none select-none"
      style={{ perspective: '900px' }}
    >
      {/* Outer rounded-square volume ring (`-12px` outside cover, matching Flutter's `VolumeRing`) */}
      <div
        aria-hidden="true"
        className="lune-animated pointer-events-none absolute -inset-3"
        style={{
          opacity: showVolumeRing ? 1 : 0,
          transform: showVolumeRing ? 'scale(1)' : 'scale(0.96)',
          transition: reducedMotion
            ? 'none'
            : 'opacity 300ms cubic-bezier(0.2, 0.9, 0.2, 1), transform 300ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
          <rect
            x="1.5"
            y="1.5"
            width="97"
            height="97"
            rx="8"
            ry="8"
            fill="none"
            stroke="rgba(255,255,255,0.24)"
            strokeWidth="1.6"
          />
          <rect
            x="1.5"
            y="1.5"
            width="97"
            height="97"
            rx="8"
            ry="8"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={100 * (1 - clampedVolume)}
            style={{
              transition: reducedMotion ? 'none' : 'stroke-dashoffset 100ms ease-out',
            }}
          />
        </svg>
      </div>

      {/* Tilting & scaling album sleeve */}
      <div
        className="lune-animated relative h-full w-full"
        style={{
          transform: reducedMotion
            ? 'none'
            : `rotateX(${isPlaying ? tilt.rx : 0}deg) rotateY(${isPlaying ? tilt.ry : 0}deg) scale(${scale})`,
          transition: reducedMotion
            ? 'none'
            : 'transform 500ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        {/* Outgoing cover stepping back into blur */}
        {previous && !reducedMotion && (
          <div
            key={`leave-${previous.key}`}
            className="lune-animated pointer-events-none absolute inset-0"
            style={{
              animation: 'lune-cover-leave 700ms cubic-bezier(0.2, 0.9, 0.2, 1) forwards',
            }}
          >
            <CoverSleeve entry={previous} />
          </div>
        )}

        {/* Arriving cover coming forward into focus */}
        <div
          key={`arrive-${current.key}`}
          className="lune-animated relative h-full w-full"
          style={{
            animation:
              transitioning && !reducedMotion
                ? 'lune-cover-arrive 700ms cubic-bezier(0.2, 0.9, 0.2, 1) forwards'
                : 'none',
          }}
        >
          <CoverSleeve entry={current} />
        </div>
      </div>

      {/* Floating volume percentage pill centered over cover */}
      <div
        aria-live="polite"
        className="lune-animated pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        style={{
          opacity: showVolumeRing ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 300ms ease-out',
        }}
      >
        <div className="rounded-full bg-black/60 px-3.5 py-1.5 text-[15px] font-extrabold text-white tabular-nums backdrop-blur-sm">
          {percent}%
        </div>
      </div>
    </div>
  )
})

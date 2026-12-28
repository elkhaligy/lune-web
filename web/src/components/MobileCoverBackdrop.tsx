import { memo, useEffect, useRef, useState } from 'react'

interface MobileCoverBackdropProps {
  coverUrl: string
  trackKey: string
  isPlaying: boolean
  reducedMotion: boolean
}

/**
 * Full-bleed atmospheric album cover backdrop for mobile (`< lg`):
 * Blooms across the upper ~46% of the viewport behind the floating glass header,
 * then feathers seamlessly into `LiquidBackground` where the lyrics begin.
 * Cross-fades with Lune's depth transition whenever the track changes.
 */
export const MobileCoverBackdrop = memo(function MobileCoverBackdrop({
  coverUrl,
  trackKey,
  isPlaying,
  reducedMotion,
}: MobileCoverBackdropProps) {
  const [current, setCurrent] = useState({ key: trackKey, url: coverUrl })
  const [previous, setPrevious] = useState<{ key: string; url: string } | null>(null)
  const [isTransitioning, setIsTransitioning] = useState(false)

  const currentRef = useRef(current)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (trackKey === currentRef.current.key && coverUrl === currentRef.current.url) return
    const outgoing = currentRef.current
    const incoming = { key: trackKey, url: coverUrl }
    currentRef.current = incoming

    setPrevious(outgoing)
    setCurrent(incoming)
    setIsTransitioning(true)

    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      setPrevious(null)
      setIsTransitioning(false)
    }, 760)
  }, [trackKey, coverUrl])

  if (!current.url && !previous?.url) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[1] h-[48vh] min-h-[280px] max-h-[440px] overflow-hidden select-none lg:hidden"
      style={{
        maskImage:
          'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.84) 36%, rgba(0,0,0,0.34) 68%, rgba(0,0,0,0) 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.84) 36%, rgba(0,0,0,0.34) 68%, rgba(0,0,0,0) 100%)',
      }}
    >
      <div
        className="lune-animated relative h-full w-full"
        style={{
          opacity: isPlaying ? 0.88 : 0.58,
          transform: isPlaying ? 'scale(1)' : 'scale(0.97)',
          transition: reducedMotion
            ? 'none'
            : 'opacity 600ms cubic-bezier(0.2, 0.9, 0.2, 1), transform 600ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        {/* Outgoing cover stepping softly back */}
        {previous?.url && (
          <img
            key={`prev-${previous.key}`}
            src={previous.url}
            alt=""
            draggable={false}
            className="lune-animated absolute inset-0 h-full w-full object-cover object-center"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-cover-leave 700ms cubic-bezier(0.2, 0.9, 0.2, 1) forwards',
            }}
          />
        )}

        {/* Current cover arriving smoothly */}
        {current.url && (
          <img
            key={`curr-${current.key}`}
            src={current.url}
            alt=""
            draggable={false}
            className="lune-animated absolute inset-0 h-full w-full object-cover object-center"
            style={{
              animation:
                isTransitioning && !reducedMotion
                  ? 'lune-cover-arrive 700ms cubic-bezier(0.2, 0.9, 0.2, 1) forwards'
                  : 'none',
            }}
          />
        )}
      </div>

      {/* Subtle top scrim so the floating Liquid Glass header stays crisp on bright artwork */}
      <div
        className="absolute inset-x-0 top-0 h-28"
        style={{
          background:
            'linear-gradient(to bottom, rgba(11,7,22,0.56) 0%, rgba(11,7,22,0.16) 55%, rgba(11,7,22,0) 100%)',
        }}
      />
    </div>
  )
})

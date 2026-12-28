import { memo, useEffect, useRef, useState } from 'react'

interface MobileCoverBackdropProps {
  coverUrl: string
  trackKey: string
  isPlaying: boolean
  reducedMotion: boolean
}

function CoverStack({
  url,
  trackKey,
  previous,
  isTransitioning,
  reducedMotion,
}: {
  url: string
  trackKey: string
  previous: { key: string; url: string } | null
  isTransitioning: boolean
  reducedMotion: boolean
}) {
  return (
    <>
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
      {url && (
        <img
          key={`curr-${trackKey}`}
          src={url}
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
    </>
  )
}

/**
 * Framed rectangular album cover for mobile (`< lg`) sitting cleanly below the
 * Liquid Glass top bar with true multi-stage progressive blur (`0px -> 4px ->
 * 12px -> 24px`) that melts smoothly downward into `LiquidBackground` right
 * where the lyrics begin.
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
      className="pointer-events-none fixed inset-x-0 top-[76px] z-[1] px-4 select-none lg:hidden"
    >
      <div
        className="lune-animated relative mx-auto h-[32vh] min-h-[210px] max-h-[310px] w-full max-w-md overflow-hidden rounded-[24px]"
        style={{
          opacity: isPlaying ? 0.94 : 0.62,
          transform: isPlaying ? 'scale(1)' : 'scale(0.97)',
          transition: reducedMotion
            ? 'none'
            : 'opacity 600ms cubic-bezier(0.2, 0.9, 0.2, 1), transform 600ms cubic-bezier(0.2, 0.9, 0.2, 1)',
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.96) 40%, rgba(0,0,0,0.48) 72%, rgba(0,0,0,0) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.96) 40%, rgba(0,0,0,0.48) 72%, rgba(0,0,0,0) 100%)',
        }}
      >
        {/* Sharp base cover across the upper half */}
        <CoverStack
          url={current.url}
          trackKey={current.key}
          previous={previous}
          isTransitioning={isTransitioning}
          reducedMotion={reducedMotion}
        />

        {/* Stage 1 progressive blur: subtle softness starting around 30% */}
        <div
          className="absolute inset-0 backdrop-blur-[4px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 26%, black 52%, black 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 26%, black 52%, black 100%)',
          }}
        />

        {/* Stage 2 progressive blur: dreamy mid-melt starting around 46% */}
        <div
          className="absolute inset-0 backdrop-blur-[12px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 44%, black 72%, black 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 44%, black 72%, black 100%)',
          }}
        />

        {/* Stage 3 progressive blur: deep watercolor dissolve along the bottom edge */}
        <div
          className="absolute inset-0 backdrop-blur-[26px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 60%, black 92%, black 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 60%, black 92%, black 100%)',
          }}
        />
      </div>
    </div>
  )
})

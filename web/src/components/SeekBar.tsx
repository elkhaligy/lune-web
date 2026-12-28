import { useRef, useState, type PointerEvent } from 'react'

interface SeekBarProps {
  positionSeconds: number
  durationSeconds: number
  onSeek: (seconds: number) => void
}

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/**
 * Exact web port of Flutter's `SeekBar`:
 * 4px line that thickens to 6px and scales a 12px white knob from 0 → 1 on
 * hover or pointer drag, committing the seek on release.
 */
export function SeekBar({ positionSeconds, durationSeconds, onSeek }: SeekBarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [draggedFraction, setDraggedFraction] = useState<number | null>(null)

  const fraction =
    draggedFraction ??
    (durationSeconds > 0 ? Math.min(1, Math.max(0, positionSeconds / durationSeconds)) : 0)
  const isActive = isHovered || draggedFraction !== null

  const fractionAt = (clientX: number): number => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.min(0.999, Math.max(0, (clientX - rect.left) / rect.width))
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (durationSeconds <= 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraggedFraction(fractionAt(event.clientX))
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (draggedFraction === null) return
    setDraggedFraction(fractionAt(event.clientX))
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (draggedFraction === null) return
    const finalFraction = fractionAt(event.clientX)
    setDraggedFraction(null)
    onSeek(finalFraction * durationSeconds)
  }

  return (
    <div className="w-full lg:max-w-[340px] select-none">
      <div
        ref={barRef}
        role="slider"
        tabIndex={0}
        aria-label="Song position"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationSeconds)}
        aria-valuenow={Math.round(fraction * durationSeconds)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDraggedFraction(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') onSeek(Math.min(durationSeconds, positionSeconds + 5))
          if (event.key === 'ArrowLeft') onSeek(Math.max(0, positionSeconds - 5))
        }}
        className="relative flex h-6 cursor-pointer touch-none items-center outline-none"
      >
        {/* Background track */}
        <div
          className="w-full rounded-full bg-white/24 transition-[height] duration-150"
          style={{ height: isActive ? 6 : 4 }}
        />

        {/* Filled progress */}
        <div
          className="pointer-events-none absolute left-0 rounded-full bg-white transition-[height] duration-150"
          style={{
            height: isActive ? 6 : 4,
            width: `${fraction * 100}%`,
          }}
        />

        {/* 12px white knob that scales 0 → 1 on hover/drag */}
        <div
          className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform duration-150"
          style={{
            left: `${fraction * 100}%`,
            transform: `translate(-50%, -50%) scale(${isActive ? 1 : 0})`,
          }}
        />
      </div>

      <div className="flex justify-between text-[11px] font-medium text-white/60 tabular-nums">
        <span>{formatTime(fraction * durationSeconds)}</span>
        <span>{formatTime(durationSeconds)}</span>
      </div>
    </div>
  )
}

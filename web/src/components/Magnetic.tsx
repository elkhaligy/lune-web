import { type PointerEvent, type ReactNode, useState } from 'react'

interface MagneticProps {
  children: ReactNode
  strength?: number
  disabled?: boolean
  className?: string
}

/**
 * Pulls its child toward the pointer on hover and springs back elastically on leave,
 * matching Shehab's portfolio `Magnetic` interaction without browser globals.
 */
export function Magnetic({
  children,
  strength = 0.28,
  disabled = false,
  className = '',
}: MagneticProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0, active: false })

  if (disabled) {
    return <span className={`inline-flex ${className}`}>{children}</span>
  }

  const handleMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const dx = (event.clientX - (rect.left + rect.width / 2)) * strength
    const dy = (event.clientY - (rect.top + rect.height / 2)) * strength
    setOffset({ x: dx, y: dy, active: true })
  }

  const handleLeave = () => {
    setOffset({ x: 0, y: 0, active: false })
  }

  return (
    <span
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        transform: `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
        transition: offset.active
          ? 'transform 140ms cubic-bezier(0.2, 0.9, 0.2, 1)'
          : 'transform 620ms cubic-bezier(0.22, 1.45, 0.36, 1)',
      }}
      className={`lune-animated inline-flex will-change-transform ${className}`}
    >
      {children}
    </span>
  )
}

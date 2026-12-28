import type { MouseEvent } from 'react'
import { rgbToCss, type CoverPalette } from '@/models/track'

export interface OverlayOrigin {
  readonly x: number
  readonly y: number
}

/** Returns the viewport center of a clicked button so a wall pours straight out of it. */
export function centerOfButton(event: MouseEvent<HTMLElement>): OverlayOrigin {
  const rect = event.currentTarget.getBoundingClientRect()
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  }
}

/**
 * Smoked frosted glass surface: lets the live `LiquidBackground` glow softly
 * through heavy backdrop blur, anchored by a single subtle top wash from the
 * active track's primary cover color so album art inside stays crisp.
 */
export function buildPanelGradient(palette: CoverPalette): string {
  return [
    `radial-gradient(95% 55% at 50% -12%, ${rgbToCss(palette[0], 0.18)} 0%, transparent 72%)`,
    'linear-gradient(180deg, rgba(16, 13, 28, 0.72) 0%, rgba(11, 9, 20, 0.80) 100%)',
  ].join(', ')
}

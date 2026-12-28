export interface Track {
  readonly id: string
  readonly title: string
  readonly artist: string
  readonly album: string
  readonly durationSeconds: number
  readonly isAdvertisement: boolean
  readonly coverUrl: string
}

export interface PlaybackSnapshot {
  readonly isDeviceActive: boolean
  readonly track: Track | null
  readonly isPlaying: boolean
  readonly positionSeconds: number
  readonly volume: number
  readonly capturedAtMs: number
}

export interface RgbColor {
  readonly r: number
  readonly g: number
  readonly b: number
}

export type CoverPalette = readonly [RgbColor, RgbColor, RgbColor, RgbColor]

export const DEFAULT_PALETTE: CoverPalette = [
  { r: 78, g: 48, b: 130 },
  { r: 36, g: 24, b: 78 },
  { r: 108, g: 64, b: 148 },
  { r: 44, g: 58, b: 118 },
]

export function rgbToCss(color: RgbColor, alpha = 1): string {
  return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${alpha})`
}

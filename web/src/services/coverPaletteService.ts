import { DEFAULT_PALETTE, type CoverPalette, type RgbColor } from '@/models/track'

const COVER_COLOR_COUNT = 4
const SATURATION_GAIN = 1.35
const LIGHTEST = 0.55
const DARKEST = 0.22

/**
 * Picks 4 ambient background colors from sampled album cover pixels.
 * Exact port of Lune's `cover_palette.dart`.
 */
export function buildPaletteFromPixels(pixels: RgbColor[]): CoverPalette {
  if (pixels.length === 0) return DEFAULT_PALETTE

  const groups = new Map<number, RgbColor[]>()
  for (const pixel of pixels) {
    const r = pixel.r / 255
    const g = pixel.g / 255
    const b = pixel.b / 255
    const key = Math.round(r * 5) * 36 + Math.round(g * 5) * 6 + Math.round(b * 5)
    const bucket = groups.get(key)
    if (bucket) bucket.push(pixel)
    else groups.set(key, [pixel])
  }

  const shades = [...groups.values()]
    .map((group) => ({ color: average(group), count: group.length }))
    .sort((a, b) => b.count - a.count)

  if (shades.length === 0) return DEFAULT_PALETTE

  const picked: RgbColor[] = [shades[0].color]
  while (picked.length < COVER_COLOR_COUNT && picked.length < shades.length) {
    let bestShade = shades[0]
    let bestWorth = -1
    for (const shade of shades) {
      let minDist = Number.POSITIVE_INFINITY
      for (const other of picked) {
        const dist = colorDistance(shade.color, other)
        if (dist < minDist) minDist = dist
      }
      const worth = minDist * (1 + (shade.count / pixels.length) * 4)
      if (worth > bestWorth) {
        bestWorth = worth
        bestShade = shade
      }
    }
    picked.push(bestShade.color)
  }

  const fitted = Array.from({ length: COVER_COLOR_COUNT }, (_, index) =>
    fitColor(picked[index % picked.length]),
  )
  return [fitted[0], fitted[1], fitted[2], fitted[3]]
}

function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = (a.r - b.r) / 255
  const dg = (a.g - b.g) / 255
  const db = (a.b - b.b) / 255
  return dr * dr + dg * dg + db * db
}

function average(colors: RgbColor[]): RgbColor {
  let r = 0
  let g = 0
  let b = 0
  for (const color of colors) {
    r += color.r
    g += color.g
    b += color.b
  }
  const count = colors.length
  return { r: r / count, g: g / count, b: b / count }
}

function fitColor(color: RgbColor): RgbColor {
  const [h, s, l] = rgbToHsl(color.r, color.g, color.b)
  const nextS = Math.min(1, Math.max(0, s * SATURATION_GAIN))
  const nextL = Math.min(LIGHTEST, Math.max(DARKEST, l))
  return hslToRgb(h, nextS, nextL)
}

function rgbToHsl(r255: number, g255: number, b255: number): [number, number, number] {
  const r = r255 / 255
  const g = g255 / 255
  const b = b255 / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2

  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h / 6, s, l]
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  if (s === 0) {
    const v = Math.round(l * 255)
    return { r: v, g: v, b: v }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue2rgb = (t0: number) => {
    let t = t0
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return {
    r: Math.round(hue2rgb(h + 1 / 3) * 255),
    g: Math.round(hue2rgb(h) * 255),
    b: Math.round(hue2rgb(h - 1 / 3) * 255),
  }
}

import type { RgbColor } from '@/models/track'

const SAMPLED_WIDTH = 24

/**
 * Loads an image with CORS enabled and samples its pixels on an offscreen canvas
 * so the cover palette service can extract Lune's 4 ambient colors.
 */
export async function sampleImagePixels(imageUrl: string): Promise<RgbColor[] | null> {
  if (!imageUrl) return null

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const aspect = img.naturalHeight > 0 ? img.naturalHeight / img.naturalWidth : 1
        const width = SAMPLED_WIDTH
        const height = Math.max(1, Math.round(SAMPLED_WIDTH * aspect))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const data = ctx.getImageData(0, 0, width, height).data
        const pixels: RgbColor[] = []
        for (let i = 0; i < data.length; i += 4) {
          pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] })
        }
        resolve(pixels)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = imageUrl
  })
}

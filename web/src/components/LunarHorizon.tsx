import { memo, useEffect, useRef } from 'react'

interface LunarHorizonProps {
  /** Moon illumination phase: 0 = new, 1 = full. */
  targetPhase: number
  reducedMotion: boolean
}

interface SpherePoint {
  at: number
  nx: number
  nz: number
  u: number
  row: number
  edge: number
}

interface MoonRenderer {
  draw: (phase: number, spin: number) => void
}

const MAP_WIDTH = 512
const MAP_HEIGHT = MAP_WIDTH / 2
const MOON_RESOLUTION = 320
const STARFIELD_WIDTH = 960
const STARFIELD_HEIGHT = 640
const STAR_COUNT = 84

/**
 * Procedural 3D cratered lunar sphere ported from Lune's landing page (`docs/moon.js`):
 * precomputes lunar maria (seas), 300 craters, and sphere-projection points once
 * so each phase/spin redraw is a fast typed-array pass.
 */
function createMoonRenderer(canvas: HTMLCanvasElement): MoonRenderer | null {
  const context = canvas.getContext('2d')
  if (!context) return null

  const size = canvas.width
  const image = context.createImageData(size, size)

  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const surface = new Float32Array(MAP_WIDTH * MAP_HEIGHT).fill(0.86)

  const stamp = (
    count: number,
    smallest: number,
    largest: number,
    paint: (distance: number) => number,
  ) => {
    for (let i = 0; i < count; i++) {
      const cx = random() * MAP_WIDTH
      const cy = random() * MAP_HEIGHT
      const radius = smallest + random() ** 3 * (largest - smallest)
      const yMin = Math.max(0, Math.floor(cy - radius * 1.3))
      const yMax = Math.min(MAP_HEIGHT, cy + radius * 1.3)
      for (let y = yMin; y < yMax; y++) {
        for (let x = Math.floor(cx - radius * 1.3); x < cx + radius * 1.3; x++) {
          const distance = Math.hypot(x - cx, y - cy) / radius
          if (distance < 1.3) {
            surface[y * MAP_WIDTH + ((x + MAP_WIDTH) % MAP_WIDTH)] += paint(distance)
          }
        }
      }
    }
  }

  stamp(34, 18, 70, (d) => -0.09 * Math.max(0, 1 - d * d))
  stamp(300, 2, 17, (d) => (d < 0.8 ? -0.05 * (1 - d * d) : d < 1.15 ? 0.06 : 0))
  for (let i = 0; i < surface.length; i++) {
    surface[i] += (random() - 0.5) * 0.06
  }

  const points: SpherePoint[] = []
  const half = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half
      const ny = (y + 0.5 - half) / half
      const square = nx * nx + ny * ny
      if (square >= 1) continue
      const nz = Math.sqrt(1 - square)
      points.push({
        at: (y * size + x) * 4,
        nx,
        nz,
        u: (Math.atan2(nx, nz) / (2 * Math.PI) + 1) * MAP_WIDTH,
        row: Math.floor((Math.asin(ny) / Math.PI + 0.5) * (MAP_HEIGHT - 1)) * MAP_WIDTH,
        edge: Math.min(1, (1 - Math.sqrt(square)) * half),
      })
    }
  }

  return {
    draw(phase: number, spin: number) {
      const angle = (1 - phase) * Math.PI * 0.92
      const lightX = -Math.sin(angle)
      const lightZ = Math.cos(angle)
      const data = image.data

      for (const point of points) {
        const value = surface[point.row + (Math.floor(point.u + spin * MAP_WIDTH) % MAP_WIDTH)]
        const lit = Math.max(0, Math.min(1, (point.nx * lightX + point.nz * lightZ) * 3.2))
        const shade = value * (0.45 + 0.55 * point.nz ** 0.5)
        data[point.at] = 26 + lit * (shade * 255 - 8)
        data[point.at + 1] = 20 + lit * (shade * 245 - 8)
        data[point.at + 2] = 52 + lit * (shade * 232 - 30)
        data[point.at + 3] = point.edge * 255
      }
      context.putImageData(image, 0, 0)
    },
  }
}

function paintStarfield(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d')
  if (!context) return

  let seed = 29
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#FFFFFF'

  for (let i = 0; i < STAR_COUNT; i++) {
    const x = random() * canvas.width
    const y = random() * canvas.height
    const size = random() * 1.6 + 0.4
    context.globalAlpha = 0.16 + random() * 0.52
    context.fillRect(x, y, size, size)
  }
}

/**
 * Giant backlit 3D cratered moon rising from the top horizon over a starry
 * night sky, waxing smoothly as the user enters their Spotify Client ID.
 */
export const LunarHorizon = memo(function LunarHorizon({
  targetPhase,
  reducedMotion,
}: LunarHorizonProps) {
  const moonCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const starsCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<MoonRenderer | null>(null)
  const stateRef = useRef({
    phase: targetPhase,
    targetPhase,
    spin: 0.2,
  })

  useEffect(() => {
    stateRef.current.targetPhase = targetPhase
    if (reducedMotion && rendererRef.current) {
      stateRef.current.phase = targetPhase
      rendererRef.current.draw(targetPhase, stateRef.current.spin)
    }
  }, [targetPhase, reducedMotion])

  useEffect(() => {
    if (starsCanvasRef.current) {
      paintStarfield(starsCanvasRef.current)
    }
    if (moonCanvasRef.current && !rendererRef.current) {
      rendererRef.current = createMoonRenderer(moonCanvasRef.current)
    }
    const renderer = rendererRef.current
    if (!renderer) return

    const current = stateRef.current
    if (reducedMotion) {
      current.phase = current.targetPhase
      renderer.draw(current.phase, current.spin)
      return
    }

    renderer.draw(current.phase, current.spin)
    let lastMs = Date.now()
    const timer = setInterval(() => {
      const now = Date.now()
      const dt = Math.min(0.08, (now - lastMs) / 1000)
      lastMs = now

      current.phase += (current.targetPhase - current.phase) * Math.min(1, dt * 6)
      current.spin = (current.spin + dt / 80) % 1
      renderer.draw(current.phase, current.spin)
    }, 33)

    return () => clearInterval(timer)
  }, [reducedMotion])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
      {/* Crisp starfield over the drifting liquid night */}
      <canvas
        ref={starsCanvasRef}
        width={STARFIELD_WIDTH}
        height={STARFIELD_HEIGHT}
        className="absolute inset-0 h-full w-full object-cover opacity-90"
      />

      {/* Giant 3D cratered moon rising from the upper horizon */}
      <div className="absolute -top-[42px] left-1/2 h-[284px] w-[284px] -translate-x-1/2 sm:-top-[96px] sm:h-[380px] sm:w-[380px] lg:-top-[108px] lg:h-[430px] lg:w-[430px]">
        <canvas
          ref={moonCanvasRef}
          width={MOON_RESOLUTION}
          height={MOON_RESOLUTION}
          className="h-full w-full opacity-92 [filter:drop-shadow(0_18px_58px_rgba(214,200,255,0.50))]"
        />
      </div>

      {/* Atmospheric gradient so typography stays crisp even at full moon */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,7,22,0.38) 0%, rgba(11,7,22,0.06) 20%, rgba(11,7,22,0.48) 46%, rgba(11,7,22,0.86) 72%, rgba(11,7,22,0.94) 100%)',
        }}
      />
    </div>
  )
})

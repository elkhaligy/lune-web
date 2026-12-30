import { memo, useEffect, useRef } from 'react'

interface LunarHorizonProps {
  /** Moon illumination phase: 0 = new, 1 = full. */
  targetPhase: number
  /** Compact size when showing the 3-step Spotify setup strip. */
  compact?: boolean
  /** Normalized cursor position (-1..1) for live sunlight & parallax response. */
  pointer?: { readonly x: number; readonly y: number }
  reducedMotion: boolean
}

interface SpherePixel {
  readonly at: number
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly uBase: number
  readonly row: number
  readonly alpha: number
}

interface StarSpec {
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly baseAlpha: number
  readonly speed: number
  readonly offset: number
}

interface MoonRenderer {
  draw: (phase: number, spin: number, pointerX: number, pointerY: number) => void
}

const MAP_WIDTH = 512
const MAP_HEIGHT = 256
const MOON_RESOLUTION = 300
const STARFIELD_WIDTH = 960
const STARFIELD_HEIGHT = 640
const STAR_COUNT = 110
const BUMP_STRENGTH = 1.9

function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647)
  n = (n ^ (n >>> 13)) >>> 0
  n = Math.imul(n, 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function valueNoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  return lerp(
    lerp(
      lerp(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), ux),
      lerp(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), ux),
      uy,
    ),
    lerp(
      lerp(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), ux),
      lerp(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), ux),
      uy,
    ),
    uz,
  )
}

function fbm3(x: number, y: number, z: number, octaves: number): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3(x * freq, y * freq, z * freq)
    freq *= 2.04
    amp *= 0.5
  }
  return sum
}

interface CraterSpec {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly r: number
  readonly depth: number
  readonly ray: boolean
}

const CRATERS: readonly CraterSpec[] = (() => {
  let seed = 41
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const list: CraterSpec[] = []

  const heroes = [
    { x: 0.16, y: 0.56, z: 0.81, r: 0.13, ray: true },
    { x: -0.34, y: -0.1, z: 0.93, r: 0.11, ray: true },
    { x: 0.42, y: -0.34, z: 0.84, r: 0.14, ray: false },
    { x: -0.78, y: 0.24, z: -0.58, r: 0.13, ray: true },
    { x: 0.72, y: -0.18, z: -0.67, r: 0.12, ray: false },
  ]
  for (const h of heroes) {
    const len = Math.hypot(h.x, h.y, h.z)
    list.push({ x: h.x / len, y: h.y / len, z: h.z / len, r: h.r, depth: 0.42, ray: h.ray })
  }

  for (let i = 0; i < 165; i++) {
    const u = rand() * 2 - 1
    const theta = rand() * Math.PI * 2
    const sq = Math.sqrt(1 - u * u)
    const r = 0.024 + rand() ** 3.1 * 0.13
    list.push({
      x: sq * Math.cos(theta),
      y: u,
      z: sq * Math.sin(theta),
      r,
      depth: 0.18 + rand() * 0.26,
      ray: false,
    })
  }
  return list
})()

const MARIA = [
  { x: -0.32, y: -0.22, z: 0.92, r: 0.48, strength: 0.58 },
  { x: 0.18, y: -0.26, z: 0.95, r: 0.34, strength: 0.54 },
  { x: 0.36, y: 0.02, z: 0.93, r: 0.32, strength: 0.54 },
  { x: -0.05, y: 0.22, z: 0.97, r: 0.26, strength: 0.4 },
  { x: 0.58, y: -0.14, z: 0.8, r: 0.24, strength: 0.52 },
  { x: -0.78, y: -0.18, z: -0.59, r: 0.46, strength: 0.52 },
  { x: 0.54, y: 0.22, z: -0.81, r: 0.42, strength: 0.48 },
] as const

function sampleMoonSurface(px: number, py: number, pz: number): { height: number; albedo: number } {
  const warp = fbm3(px * 2.1 + 3.1, py * 2.1 - 1.4, pz * 2.1 + 2.2, 3) * 0.34
  let mariaMask = 0
  for (const m of MARIA) {
    const d = Math.hypot(px - m.x, py - m.y, pz - m.z) + warp - 0.16
    if (d < m.r) {
      const t = 1 - d / m.r
      mariaMask = Math.max(mariaMask, t * t * (3 - 2 * t) * m.strength)
    }
  }

  const macroNoise = fbm3(px * 3.4, py * 3.4, pz * 3.4, 3)
  const microNoise = fbm3(px * 13.5 + 7.2, py * 13.5 - 3.9, pz * 13.5 + 1.8, 3)
  let height = macroNoise * 0.35 + microNoise * 0.16 - mariaMask * 0.28
  let ejecta = 0

  for (const c of CRATERS) {
    const dx = px - c.x
    const dy = py - c.y
    const dz = pz - c.z
    const d2 = dx * dx + dy * dy + dz * dz
    const maxR = c.ray ? c.r * 3.4 : c.r * 1.45
    if (d2 >= maxR * maxR) continue
    const d = Math.sqrt(d2) / c.r
    if (d < 1.0) {
      const bowl = -(1 - d * d) * c.depth
      const peak = c.r > 0.09 && d < 0.25 ? (1 - d / 0.25) * 0.08 : 0
      height += bowl + peak
    } else if (d < 1.42) {
      const rt = 1 - (d - 1.0) / 0.42
      height += rt * rt * c.depth * 0.34
    }
    if (c.ray && d > 0.95 && d < 3.4) {
      const ang = Math.atan2(dy, dx)
      const rayNoise = fbm3(
        Math.cos(ang) * 4.5 + c.x * 5,
        Math.sin(ang) * 4.5 + c.y * 5,
        d * 1.4,
        2,
      )
      const fade = Math.max(0, 1 - (d - 0.95) / 2.45)
      ejecta = Math.max(ejecta, Math.max(0, rayNoise - 0.44) * fade * 0.72)
    }
  }

  const highland = 0.78 + (macroNoise - 0.5) * 0.22 + (microNoise - 0.5) * 0.14
  const albedo = Math.max(
    0.28,
    Math.min(1.0, highland * (1 - mariaMask * 0.62) + ejecta * 0.45),
  )
  return { height, albedo }
}

/**
 * Seamless equirectangular lunar terrain maps (albedo + tangent-space slopes)
 * computed once on the unit sphere so the photorealistic 3D moon can spin smoothly
 * at 60fps with real normal-mapped crater relief and cursor-reactive sunlight.
 */
function createMoonRenderer(canvas: HTMLCanvasElement): MoonRenderer | null {
  const context = canvas.getContext('2d')
  if (!context) return null

  const size = canvas.width
  const image = context.createImageData(size, size)

  const heightMap = new Float32Array(MAP_WIDTH * MAP_HEIGHT)
  const albedoMap = new Float32Array(MAP_WIDTH * MAP_HEIGHT)
  const slopeXMap = new Float32Array(MAP_WIDTH * MAP_HEIGHT)
  const slopeYMap = new Float32Array(MAP_WIDTH * MAP_HEIGHT)

  for (let y = 0; y < MAP_HEIGHT; y++) {
    const lat = ((y + 0.5) / MAP_HEIGHT - 0.5) * Math.PI
    const cosLat = Math.cos(lat)
    const sinLat = Math.sin(lat)
    const rowOffset = y * MAP_WIDTH
    for (let x = 0; x < MAP_WIDTH; x++) {
      const lon = (x / MAP_WIDTH) * Math.PI * 2
      const px = Math.sin(lon) * cosLat
      const py = sinLat
      const pz = Math.cos(lon) * cosLat
      const sample = sampleMoonSurface(px, py, pz)
      heightMap[rowOffset + x] = sample.height
      albedoMap[rowOffset + x] = sample.albedo
    }
  }

  // Precompute tangent slopes once so every spinning frame gets crisp crater relief
  for (let y = 0; y < MAP_HEIGHT; y++) {
    const yUp = Math.max(0, y - 1) * MAP_WIDTH
    const yDn = Math.min(MAP_HEIGHT - 1, y + 1) * MAP_WIDTH
    const row = y * MAP_WIDTH
    for (let x = 0; x < MAP_WIDTH; x++) {
      const xL = (x + MAP_WIDTH - 1) % MAP_WIDTH
      const xR = (x + 1) % MAP_WIDTH
      slopeXMap[row + x] = (heightMap[row + xR] - heightMap[row + xL]) * BUMP_STRENGTH
      slopeYMap[row + x] = (heightMap[yDn + x] - heightMap[yUp + x]) * BUMP_STRENGTH
    }
  }

  const points: SpherePixel[] = []
  const half = size / 2
  const radius = half - 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / radius
      const ny = (y + 0.5 - half) / radius
      const sq = nx * nx + ny * ny
      if (sq >= 1) continue
      const nz = Math.sqrt(1 - sq)
      const uBase = ((Math.atan2(nx, nz) / (Math.PI * 2) + 1) % 1) * MAP_WIDTH
      const row =
        Math.min(
          MAP_HEIGHT - 1,
          Math.max(0, Math.floor((Math.asin(ny) / Math.PI + 0.5) * MAP_HEIGHT)),
        ) * MAP_WIDTH
      const edge = Math.min(1, (1 - Math.sqrt(sq)) * radius * 0.9)
      points.push({
        at: (y * size + x) * 4,
        nx,
        ny,
        nz,
        uBase,
        row,
        alpha: Math.round(edge * 255),
      })
    }
  }

  return {
    draw(phase: number, spin: number, pointerX: number, pointerY: number) {
      // Base phase angle + interactive cursor sunlight tilt so crater shadows dance on mousemove
      const angle = (1 - phase) * Math.PI * 0.92 + pointerX * 0.24
      const lx = -Math.sin(angle)
      const ly = -0.14 + pointerY * 0.22
      const lz = Math.cos(angle)
      const lLen = Math.hypot(lx, ly, lz) || 1
      const sunX = lx / lLen
      const sunY = ly / lLen
      const sunZ = lz / lLen
      const spinShift = ((spin % 1) + 1) % 1 * MAP_WIDTH
      const data = image.data

      for (const p of points) {
        const u = Math.floor(p.uBase + spinShift) % MAP_WIDTH
        const mapIdx = p.row + u
        const sx = slopeXMap[mapIdx]
        const sy = slopeYMap[mapIdx]

        // Tangent-space normal perturbation in view space
        const bnx = p.nx - sx * p.nz
        const bny = p.ny - sy
        const bnz = p.nz + sx * p.nx
        const bLen = Math.hypot(bnx, bny, bnz) || 1

        const macroNdotL = p.nx * sunX + p.ny * sunY + p.nz * sunZ
        const detailNdotL = Math.max(0, (bnx * sunX + bny * sunY + bnz * sunZ) / bLen)
        const terminatorMask = Math.max(0, Math.min(1, (macroNdotL + 0.055) / 0.16))
        const lommel = detailNdotL / (detailNdotL + Math.max(0.2, p.nz) * 0.72)
        const lit = Math.pow(lommel * 1.56, 0.88) * terminatorMask

        const albedo = albedoMap[mapIdx]
        const earthshine = (0.085 + 0.05 * p.nz) * albedo
        const sunLight = lit * albedo

        data[p.at] = Math.min(255, sunLight * 252 + earthshine * 126)
        data[p.at + 1] = Math.min(255, sunLight * 246 + earthshine * 114)
        data[p.at + 2] = Math.min(255, sunLight * 238 + earthshine * 212)
        data[p.at + 3] = p.alpha
      }
      context.putImageData(image, 0, 0)
    },
  }
}

const STARS: readonly StarSpec[] = (() => {
  let seed = 29
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const list: StarSpec[] = []
  for (let i = 0; i < STAR_COUNT; i++) {
    list.push({
      x: rand() * STARFIELD_WIDTH,
      y: rand() * STARFIELD_HEIGHT * 0.82,
      radius: rand() * 1.15 + 0.45,
      baseAlpha: 0.16 + rand() * 0.48,
      speed: 0.8 + rand() * 2.1,
      offset: rand() * Math.PI * 2,
    })
  }
  return list
})()

function paintTwinklingStars(canvas: HTMLCanvasElement, timeSec: number): void {
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#FFFFFF'

  for (const star of STARS) {
    const twinkle = 0.55 + 0.45 * Math.sin(timeSec * star.speed + star.offset)
    context.globalAlpha = star.baseAlpha * twinkle
    context.beginPath()
    context.arc(star.x, star.y, star.radius, 0, Math.PI * 2)
    context.fill()
  }
}

/**
 * Spinning, pointer-reactive photorealistic 3D cratered moon over a twinkling
 * starfield, waxing smoothly as the listener moves from welcome to Spotify setup.
 */
export const LunarHorizon = memo(function LunarHorizon({
  targetPhase,
  compact = false,
  pointer = { x: 0, y: 0 },
  reducedMotion,
}: LunarHorizonProps) {
  const moonCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const starsCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const moonWrapRef = useRef<HTMLDivElement | null>(null)
  const starsWrapRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<MoonRenderer | null>(null)
  const stateRef = useRef({
    phase: targetPhase,
    targetPhase,
    spin: 0.04,
    pointerX: 0,
    pointerY: 0,
    targetPointerX: pointer.x,
    targetPointerY: pointer.y,
    timeSec: 0,
  })

  useEffect(() => {
    stateRef.current.targetPhase = targetPhase
    if (reducedMotion && rendererRef.current) {
      stateRef.current.phase = targetPhase
      rendererRef.current.draw(targetPhase, stateRef.current.spin, 0, 0)
    }
  }, [targetPhase, reducedMotion])

  useEffect(() => {
    stateRef.current.targetPointerX = pointer.x
    stateRef.current.targetPointerY = pointer.y
  }, [pointer.x, pointer.y])

  useEffect(() => {
    if (starsCanvasRef.current) {
      paintTwinklingStars(starsCanvasRef.current, 0)
    }
    if (moonCanvasRef.current && !rendererRef.current) {
      rendererRef.current = createMoonRenderer(moonCanvasRef.current)
    }
    const renderer = rendererRef.current
    if (!renderer) return

    const current = stateRef.current
    if (reducedMotion) {
      current.phase = current.targetPhase
      renderer.draw(current.phase, current.spin, 0, 0)
      return
    }

    renderer.draw(current.phase, current.spin, current.pointerX, current.pointerY)
    let lastMs = Date.now()
    let starFrame = 0
    const timer = setInterval(() => {
      const now = Date.now()
      const dt = Math.min(0.06, (now - lastMs) / 1000)
      lastMs = now

      current.timeSec += dt
      current.phase += (current.targetPhase - current.phase) * Math.min(1, dt * 5)
      // Visible smooth 3D rotation (~42s full revolution so craters visibly glide across the terminator)
      current.spin = (current.spin + dt / 42) % 1
      current.pointerX += (current.targetPointerX - current.pointerX) * Math.min(1, dt * 4.5)
      current.pointerY += (current.targetPointerY - current.pointerY) * Math.min(1, dt * 4.5)

      renderer.draw(current.phase, current.spin, current.pointerX, current.pointerY)

      // Smooth GPU parallax on the moon sphere and background starfield
      if (moonWrapRef.current) {
        const mx = (current.pointerX * -14).toFixed(2)
        const my = (current.pointerY * -10).toFixed(2)
        moonWrapRef.current.style.transform = `translate3d(calc(-50% + ${mx}px), ${my}px, 0)`
      }
      if (starsWrapRef.current) {
        const sx = (current.pointerX * 8).toFixed(2)
        const sy = (current.pointerY * 6).toFixed(2)
        starsWrapRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(1.04)`
      }

      // Twinkle starfield at ~15fps so it shimmers effortlessly with near-zero CPU
      starFrame++
      if (starFrame % 3 === 0 && starsCanvasRef.current) {
        paintTwinklingStars(starsCanvasRef.current, current.timeSec)
      }
    }, 24)

    return () => clearInterval(timer)
  }, [reducedMotion])

  const isBright = targetPhase >= 0.88

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
      {/* Twinkling parallax starfield */}
      <canvas
        ref={(el) => {
          starsCanvasRef.current = el
          starsWrapRef.current = el
        }}
        width={STARFIELD_WIDTH}
        height={STARFIELD_HEIGHT}
        className="lune-animated absolute inset-0 h-full w-full object-cover opacity-90 will-change-transform"
      />

      {/* Spinning photorealistic 3D cratered moon */}
      <div
        ref={moonWrapRef}
        style={{ transform: 'translate3d(-50%, 0, 0)' }}
        className={[
          'lune-animated absolute left-1/2 will-change-transform transition-[top,width,height] duration-500 ease-out',
          compact
            ? 'top-[54px] h-[168px] w-[168px] sm:top-[48px] sm:h-[210px] sm:w-[210px] lg:top-[52px] lg:h-[248px] lg:w-[248px]'
            : 'top-[62px] h-[228px] w-[228px] sm:top-[56px] sm:h-[280px] sm:w-[280px] lg:top-[64px] lg:h-[328px] lg:w-[328px]',
        ].join(' ')}
      >
        <div
          className="lune-animated absolute -inset-14 rounded-full"
          style={{
            background: isBright
              ? 'radial-gradient(circle, rgba(255,250,240,0.34) 0%, rgba(196,178,255,0.14) 45%, transparent 74%)'
              : 'radial-gradient(circle, rgba(236,228,255,0.22) 0%, rgba(150,126,232,0.08) 46%, transparent 72%)',
            animation: reducedMotion ? 'none' : 'lune-halo-pulse 4.6s ease-in-out infinite',
          }}
        />
        <canvas
          ref={moonCanvasRef}
          width={MOON_RESOLUTION}
          height={MOON_RESOLUTION}
          className="relative h-full w-full"
        />
      </div>

      {/* Atmospheric horizon gradient so typography stays crisp at every phase */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,7,22,0.20) 0%, rgba(11,7,22,0.04) 24%, rgba(11,7,22,0.34) 54%, rgba(11,7,22,0.80) 78%, rgba(11,7,22,0.92) 100%)',
        }}
      />
    </div>
  )
})

import { APP_MOTION } from '@/theme/tokens'

/**
 * GPU-composited spring wave engine ported from Lune's `LineWave` (`line_wave.dart`).
 *
 * When the active lyric line changes, the scroll container jumps immediately
 * to the new resting offset and visible lines are visually pushed back by
 * `distance`. Each line waits a staggered step (leading edge first so lines
 * never collide) and glides home on a physical underdamped spring running
 * off the main thread on the browser's compositor at native display refresh
 * (60/90/120/144Hz), accompanied by a subtle velocity-proportional motion blur
 * that peaks at maximum speed and clears well before landing:
 * - From rest (`v === 0`): uses ONLY 2 keyframes with a precomputed CSS
 *   `linear(...)` spring easing string (zero keyframe-array allocation).
 * - Interrupted mid-flight (`v !== 0`): integrates from the line's live
 *   `(y + distance, v)` while preserving any remaining stagger wait just like
 *   Flutter's `LineWave.push`.
 */

const STIFFNESS = APP_MOTION.waveStiffness
const DAMPING_RATIO = APP_MOTION.waveDampingRatio
const DAMPING = 2 * DAMPING_RATIO * Math.sqrt(STIFFNESS)
const TRANSLATION_STIFFNESS = APP_MOTION.translationStiffness
const TRANSLATION_DAMPING_RATIO = APP_MOTION.translationDampingRatio
const TRANSLATION_DAMPING = 2 * TRANSLATION_DAMPING_RATIO * Math.sqrt(TRANSLATION_STIFFNESS)
const WAVE_STEP_MS = APP_MOTION.waveStepMs
const LONGEST_WAVE_STEPS = APP_MOTION.longestWaveSteps
const TRANSLATION_REVEAL_OFFSET_PX = -6
const MOTION_BLUR_PER_SPEED = APP_MOTION.waveMotionBlurPerSpeed
const MAX_MOTION_BLUR_PX = APP_MOTION.waveMaxMotionBlurPx
const MIN_MOTION_BLUR_PX = 0.2
const SUBSTEP_SECONDS = 0.002
const REST_PIXELS = 0.03
const REST_VELOCITY = 0.8
const MAX_DURATION_SECONDS = 2.2
const SAMPLE_INTERVAL_SECONDS = 1 / 60
/** Only animate lines near the visible viewport; far off-screen lines rest at 0. */
const ACTIVE_WINDOW = 16
/** Tighter window for motion blur so off-screen lines never incur a filter pass. */
const BLUR_WINDOW = 10
/** Number of segments in the precomputed `linear(...)` spring easing curve. */
const EASING_SEGMENTS = 64
/** Velocity envelope ends at 62% of the spring duration so landing is razor-sharp. */
const BLUR_DURATION_RATIO = 0.62

export interface SpringSample {
  t: number
  y: number
  v: number
}

interface LineMotion {
  startedAtMs: number
  delayMs: number
  durationMs: number
  samples: SpringSample[]
  animation: Animation | null
  blurAnimation: Animation | null
  revealAnimation: Animation | null
}

function simulateSpring(
  initialY: number,
  initialV: number,
  stiffness: number,
  damping: number,
): SpringSample[] {
  const samples: SpringSample[] = [{ t: 0, y: initialY, v: initialV }]
  let y = initialY
  let v = initialV
  let t = 0
  let nextSampleAt = SAMPLE_INTERVAL_SECONDS

  while (t < MAX_DURATION_SECONDS) {
    v += (-stiffness * y - damping * v) * SUBSTEP_SECONDS
    y += v * SUBSTEP_SECONDS
    t += SUBSTEP_SECONDS

    if (Math.abs(y) < REST_PIXELS && Math.abs(v) < REST_VELOCITY) {
      samples.push({ t, y: 0, v: 0 })
      break
    }

    if (t >= nextSampleAt) {
      samples.push({ t, y, v })
      nextSampleAt += SAMPLE_INTERVAL_SECONDS
    }
  }

  if (samples[samples.length - 1].y !== 0) {
    samples.push({ t, y: 0, v: 0 })
  }
  return samples
}

/**
 * Integrates the damped harmonic oscillator `y'' = -k*y - c*y'` with 2ms
 * semi-implicit Euler substeps until the line settles to rest at `y = 0`.
 */
export function simulateWaveSpring(initialY: number, initialV: number): SpringSample[] {
  return simulateSpring(initialY, initialV, STIFFNESS, DAMPING)
}

/**
 * Critically damped (zero-overshoot) spring for rows opening room as
 * translations arrive: starts fast and settles softly without bouncing.
 */
export function simulateSettleSpring(initialY: number, initialV: number): SpringSample[] {
  return simulateSpring(initialY, initialV, TRANSLATION_STIFFNESS, TRANSLATION_DAMPING)
}

/**
 * Computes per-row FLIP invert offsets (`scrollDelta - prefixHeight[i]`) so
 * every row begins at its exact pre-translation screen position at t = 0 and
 * opens space smoothly while keeping the anchor line in view.
 */
export function computeTranslationInvertOffsets(
  addedHeights: readonly number[],
  scrollDelta: number,
): number[] {
  const offsets = new Array<number>(addedHeights.length)
  let prefix = 0
  for (let i = 0; i < addedHeights.length; i++) {
    offsets[i] = scrollDelta - prefix
    prefix += addedHeights[i]
  }
  return offsets
}

/**
 * Radial reveal delay radiating outward from the active/anchor line so the
 * listener reads the current line's translation first as neighbors bloom softly.
 */
export function computeTranslationRevealDelayMs(index: number, anchorIndex: number): number {
  const steps = Math.min(APP_MOTION.translationRevealMaxSteps, Math.abs(index - anchorIndex))
  return APP_MOTION.translationRevealDelayMs + steps * APP_MOTION.translationRevealStaggerMs
}

/**
 * Leading side sets off first so no line runs into another (matches `line_wave.dart`).
 */
export function computeWaveDelayMs(
  index: number,
  currentIndex: number,
  distance: number,
): number {
  const place = distance > 0 ? index - currentIndex : currentIndex - index
  return Math.max(0, Math.min(LONGEST_WAVE_STEPS, place + 2)) * WAVE_STEP_MS
}

/**
 * Computes subtle peak motion blur (in px) proportional to peak spring speed.
 */
export function computePeakMotionBlurPx(peakSpeedPxPerSec: number): number {
  const raw = Math.abs(peakSpeedPxPerSec) * MOTION_BLUR_PER_SPEED
  if (raw < MIN_MOTION_BLUR_PX) return 0
  return Math.min(MAX_MOTION_BLUR_PX, raw)
}

function buildUnitSpring(simulate: (initialY: number, initialV: number) => SpringSample[]) {
  const raw = simulate(100, 0)
  const totalSeconds = raw[raw.length - 1]?.t ?? 1
  const durationMs = Math.max(16, Math.round(totalSeconds * 1000))
  let peakUnitSpeed = 0
  const unitSamples: SpringSample[] = raw.map((point) => {
    const unitV = point.v / 100
    if (Math.abs(unitV) > peakUnitSpeed) peakUnitSpeed = Math.abs(unitV)
    return {
      t: point.t,
      y: point.y / 100,
      v: unitV,
    }
  })

  const stops: string[] = []
  for (let i = 0; i <= EASING_SEGMENTS; i++) {
    const frac = i / EASING_SEGMENTS
    const targetT = frac * totalSeconds
    const point = interpolateSample(unitSamples, targetT)
    const progress = i === 0 ? 0 : i === EASING_SEGMENTS ? 1 : 1 - point.y
    stops.push(progress.toFixed(4))
  }

  return {
    durationMs,
    totalSeconds,
    peakUnitSpeed,
    unitSamples,
    easing: `linear(${stops.join(',')})`,
  }
}

/**
 * Precomputed scale-invariant unit springs (`y(0) = 1, v(0) = 0`) and their CSS
 * `linear(...)` easing strings so normal motions run on the GPU compositor with
 * just 2 keyframes and zero per-line math allocations.
 */
const UNIT_SPRING = buildUnitSpring(simulateWaveSpring)
const UNIT_SETTLE_SPRING = buildUnitSpring(simulateSettleSpring)

export function getRestSpringEasing(): { durationMs: number; easing: string } {
  return { durationMs: UNIT_SPRING.durationMs, easing: UNIT_SPRING.easing }
}

export function getSettleSpringEasing(): { durationMs: number; easing: string } {
  return { durationMs: UNIT_SETTLE_SPRING.durationMs, easing: UNIT_SETTLE_SPRING.easing }
}

/**
 * Runs a lightweight velocity-envelope motion blur on Layer 1 (above the
 * depth-of-field blur layer so the two compose without fighting). Clears to
 * `blur(0px)` by 62% of the spring duration so the line lands crystal-sharp.
 */
function startMotionBlur(
  el: HTMLDivElement,
  peakBlurPx: number,
  durationMs: number,
  delayMs: number,
): Animation | null {
  if (peakBlurPx < MIN_MOTION_BLUR_PX || durationMs < 60) return null
  const blurDurationMs = Math.max(48, Math.round(durationMs * BLUR_DURATION_RATIO))
  return el.animate(
    [
      { offset: 0, filter: 'blur(0px)' },
      { offset: 0.08, filter: `blur(${(peakBlurPx * 0.72).toFixed(2)}px)` },
      { offset: 0.19, filter: `blur(${peakBlurPx.toFixed(2)}px)` },
      { offset: 0.39, filter: `blur(${(peakBlurPx * 0.65).toFixed(2)}px)` },
      { offset: 0.58, filter: `blur(${(peakBlurPx * 0.26).toFixed(2)}px)` },
      { offset: 0.81, filter: `blur(${(peakBlurPx * 0.05).toFixed(2)}px)` },
      { offset: 1, filter: 'blur(0px)' },
    ],
    {
      duration: blurDurationMs,
      delay: delayMs,
      easing: 'linear',
      fill: 'none',
    },
  )
}

function interpolateSample(samples: SpringSample[], t: number): { y: number; v: number } {
  if (samples.length === 0) return { y: 0, v: 0 }
  if (t <= 0) return { y: samples[0].y, v: samples[0].v }
  const last = samples[samples.length - 1]
  if (t >= last.t) return { y: 0, v: 0 }

  const exactIdx = t / SAMPLE_INTERVAL_SECONDS
  let idx = Math.min(samples.length - 2, Math.max(0, Math.floor(exactIdx)))
  while (idx > 0 && samples[idx].t > t) idx--
  while (idx < samples.length - 2 && samples[idx + 1].t < t) idx++

  const a = samples[idx]
  const b = samples[idx + 1]
  const span = Math.max(1e-6, b.t - a.t)
  const f = Math.max(0, Math.min(1, (t - a.t) / span))
  return {
    y: a.y + (b.y - a.y) * f,
    v: a.v + (b.v - a.v) * f,
  }
}

export class LineWaveEngine {
  private lines: LineMotion[] = []

  resize(count: number): void {
    while (this.lines.length < count) {
      this.lines.push({
        startedAtMs: 0,
        delayMs: 0,
        durationMs: 0,
        samples: [],
        animation: null,
        blurAnimation: null,
        revealAnimation: null,
      })
    }
    if (this.lines.length > count) {
      for (let i = count; i < this.lines.length; i++) {
        this.lines[i].animation?.cancel()
        this.lines[i].blurAnimation?.cancel()
        this.lines[i].revealAnimation?.cancel()
      }
      this.lines.length = count
    }
  }

  /**
   * Pushes lines near `currentIndex` by `distance` pixels and runs GPU-composited
   * spring animations + subtle velocity motion blur on visible line elements.
   */
  push(
    distance: number,
    currentIndex: number,
    elements: Array<HTMLDivElement | null>,
    nowMs: number,
  ): void {
    this.resize(elements.length)

    for (let index = 0; index < elements.length; index++) {
      const el = elements[index]
      const state = this.lines[index]
      const rowDistance = Math.abs(index - currentIndex)
      const inWindow = rowDistance <= ACTIVE_WINDOW

      if (!el || !inWindow) {
        if (state.animation || state.blurAnimation) {
          state.animation?.cancel()
          state.blurAnimation?.cancel()
          state.animation = null
          state.blurAnimation = null
          state.samples = []
          state.delayMs = 0
          state.durationMs = 0
        }
        continue
      }

      const sampled = sampleLineState(state, nowMs)
      const isAtRest = Math.abs(sampled.y) < REST_PIXELS && Math.abs(sampled.v) < REST_VELOCITY
      const startY = sampled.y + distance
      const startV = sampled.v

      // Match Flutter's `line_wave.dart`: assign fresh stagger only when starting
      // from rest; if interrupted while still waiting, keep remaining wait time;
      // if already moving, continue immediately with current velocity preserved.
      const delayMs = isAtRest
        ? computeWaveDelayMs(index, currentIndex, distance)
        : sampled.remainingDelayMs

      state.animation?.cancel()
      state.blurAnimation?.cancel()
      state.blurAnimation = null
      state.startedAtMs = nowMs
      state.delayMs = delayMs

      if (Math.abs(startY) < REST_PIXELS && Math.abs(startV) < REST_VELOCITY) {
        state.animation = null
        state.samples = []
        state.durationMs = 0
        continue
      }

      // Fast path: starting from rest (`v === 0`) uses the precomputed `linear(...)`
      // spring easing with only 2 keyframes — zero per-line keyframe array allocation
      // and native 120Hz/144Hz compositor interpolation.
      if (Math.abs(startV) < 0.01) {
        const scaledSamples: SpringSample[] = UNIT_SPRING.unitSamples.map((point) => ({
          t: point.t,
          y: point.y * startY,
          v: point.v * startY,
        }))
        state.samples = scaledSamples
        state.durationMs = UNIT_SPRING.durationMs

        const anim = el.animate(
          [
            { transform: `translate3d(0, ${startY.toFixed(3)}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: UNIT_SPRING.durationMs,
            delay: delayMs,
            easing: UNIT_SPRING.easing,
            fill: 'backwards',
          },
        )
        state.animation = anim

        if (rowDistance >= 1 && rowDistance <= BLUR_WINDOW) {
          const peakBlur = computePeakMotionBlurPx(Math.abs(startY) * UNIT_SPRING.peakUnitSpeed)
          state.blurAnimation = startMotionBlur(el, peakBlur, UNIT_SPRING.durationMs, delayMs)
        }
        continue
      }

      // Interrupted mid-flight (`v !== 0`): integrate the exact trajectory from
      // `(startY, startV)` so velocity carries smoothly into the new target.
      const samples = simulateWaveSpring(startY, startV)
      const totalSeconds = samples[samples.length - 1]?.t ?? 0
      const durationMs = Math.max(0, Math.round(totalSeconds * 1000))
      state.samples = samples
      state.durationMs = durationMs

      if (durationMs < 16 || samples.length < 2 || totalSeconds <= 0) {
        state.animation = null
        continue
      }

      let peakSpeed = 0
      const keyframes: Keyframe[] = samples.map((point, idx) => {
        if (Math.abs(point.v) > peakSpeed) peakSpeed = Math.abs(point.v)
        return {
          offset: idx === samples.length - 1 ? 1 : Math.min(0.9999, point.t / totalSeconds),
          transform: `translate3d(0, ${point.y.toFixed(3)}px, 0)`,
        }
      })

      const anim = el.animate(keyframes, {
        duration: durationMs,
        delay: delayMs,
        easing: 'linear',
        fill: 'backwards',
      })
      state.animation = anim

      if (rowDistance >= 1 && rowDistance <= BLUR_WINDOW) {
        const peakBlur = computePeakMotionBlurPx(peakSpeed)
        state.blurAnimation = startMotionBlur(el, peakBlur, durationMs, delayMs)
      }
    }
  }

  /**
   * Smoothly opens room for arriving translations using GPU-composited FLIP
   * offsets on a critically damped (zero-overshoot) spring, paired with a
   * subtle downward unfold and radial fade on visible translation elements.
   *
   * Because row glide runs through `LineWaveEngine`, a line change mid-reveal
   * samples each row's live `(y, v)` and hands off seamlessly into the wave.
   */
  spread(
    invertOffsets: readonly number[],
    anchorIndex: number,
    rowElements: Array<HTMLDivElement | null>,
    translationElements: Array<HTMLDivElement | null>,
    animateRevealOpacity: boolean,
    nowMs: number,
  ): void {
    this.resize(rowElements.length)

    for (let index = 0; index < rowElements.length; index++) {
      const el = rowElements[index]
      const state = this.lines[index]
      const rowDistance = Math.abs(index - anchorIndex)
      const inWindow = rowDistance <= ACTIVE_WINDOW

      state.revealAnimation?.cancel()
      state.revealAnimation = null

      if (!el || !inWindow) {
        if (state.animation || state.blurAnimation) {
          state.animation?.cancel()
          state.blurAnimation?.cancel()
          state.animation = null
          state.blurAnimation = null
          state.samples = []
          state.delayMs = 0
          state.durationMs = 0
        }
        continue
      }

      const sampled = sampleLineState(state, nowMs)
      const startY = sampled.y + (invertOffsets[index] ?? 0)
      const startV = sampled.v

      state.animation?.cancel()
      state.blurAnimation?.cancel()
      state.blurAnimation = null
      state.startedAtMs = nowMs
      state.delayMs = 0

      if (Math.abs(startY) < REST_PIXELS && Math.abs(startV) < REST_VELOCITY) {
        state.animation = null
        state.samples = []
        state.durationMs = 0
      } else if (Math.abs(startV) < 0.01) {
        state.samples = UNIT_SETTLE_SPRING.unitSamples.map((point) => ({
          t: point.t,
          y: point.y * startY,
          v: point.v * startY,
        }))
        state.durationMs = UNIT_SETTLE_SPRING.durationMs
        state.animation = el.animate(
          [
            { transform: `translate3d(0, ${startY.toFixed(3)}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: UNIT_SETTLE_SPRING.durationMs,
            easing: UNIT_SETTLE_SPRING.easing,
            fill: 'backwards',
          },
        )
      } else {
        const samples = simulateSettleSpring(startY, startV)
        const totalSeconds = samples[samples.length - 1]?.t ?? 0
        const durationMs = Math.max(0, Math.round(totalSeconds * 1000))
        state.samples = samples
        state.durationMs = durationMs

        if (durationMs < 16 || samples.length < 2 || totalSeconds <= 0) {
          state.animation = null
        } else {
          const keyframes: Keyframe[] = samples.map((point, idx) => ({
            offset: idx === samples.length - 1 ? 1 : Math.min(0.9999, point.t / totalSeconds),
            transform: `translate3d(0, ${point.y.toFixed(3)}px, 0)`,
          }))
          state.animation = el.animate(keyframes, {
            duration: durationMs,
            easing: 'linear',
            fill: 'backwards',
          })
        }
      }

      const translationEl = translationElements[index]
      if (animateRevealOpacity && translationEl) {
        const revealDelayMs = computeTranslationRevealDelayMs(index, anchorIndex)
        state.revealAnimation = translationEl.animate(
          [
            {
              opacity: 0,
              transform: `translate3d(0, ${TRANSLATION_REVEAL_OFFSET_PX}px, 0)`,
            },
            {
              opacity: 1,
              transform: 'translate3d(0, 0, 0)',
            },
          ],
          {
            duration: APP_MOTION.translationRevealMs,
            delay: revealDelayMs,
            easing: APP_MOTION.settleCurve,
            fill: 'backwards',
          },
        )
      }
    }
  }

  cancelAll(): void {
    for (const line of this.lines) {
      line.animation?.cancel()
      line.blurAnimation?.cancel()
      line.revealAnimation?.cancel()
      line.animation = null
      line.blurAnimation = null
      line.revealAnimation = null
      line.samples = []
      line.delayMs = 0
      line.durationMs = 0
    }
  }
}

export function sampleLineState(
  state: Pick<LineMotion, 'startedAtMs' | 'delayMs' | 'samples' | 'animation'>,
  nowMs: number,
): { y: number; v: number; remainingDelayMs: number } {
  if (state.samples.length === 0) {
    return { y: 0, v: 0, remainingDelayMs: 0 }
  }
  const animTime = state.animation?.currentTime
  const elapsedMs =
    typeof animTime === 'number' && Number.isFinite(animTime)
      ? Math.max(0, animTime)
      : Math.max(0, nowMs - state.startedAtMs)

  if (elapsedMs < state.delayMs) {
    const first = state.samples[0]
    return { y: first.y, v: first.v, remainingDelayMs: state.delayMs - elapsedMs }
  }

  const t = (elapsedMs - state.delayMs) / 1000
  const last = state.samples[state.samples.length - 1]
  if (t >= last.t) {
    return { y: 0, v: 0, remainingDelayMs: 0 }
  }

  const { y, v } = interpolateSample(state.samples, t)
  return { y, v, remainingDelayMs: 0 }
}

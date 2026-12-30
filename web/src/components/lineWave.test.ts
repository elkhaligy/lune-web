import { describe, expect, it, vi } from 'vitest'
import {
  computePeakMotionBlurPx,
  computeTranslationInvertOffsets,
  computeTranslationRevealDelayMs,
  computeWaveDelayMs,
  getRestSpringEasing,
  getSettleSpringEasing,
  LineWaveEngine,
  sampleLineState,
  simulateSettleSpring,
  simulateWaveSpring,
} from '@/components/lineWave'

describe('lineWave spring motion', () => {
  it('starts fast, cushions gently, and settles smoothly to zero', () => {
    const samples = simulateWaveSpring(100, 0)
    const sampleAt = (seconds: number) =>
      sampleLineState(
        { startedAtMs: 0, delayMs: 0, samples, animation: null },
        seconds * 1000,
      )

    // Frame-by-frame trajectory checks along the way, not only at the end.
    const early = sampleAt(0.12)
    const mid = sampleAt(0.3)
    const arrival = sampleAt(0.55)
    const end = sampleAt(1.5)

    // Starts quickly downward from 100px
    expect(early.y).toBeLessThan(80)
    expect(early.y).toBeGreaterThan(50)
    expect(early.v).toBeLessThan(-250)

    // Decelerates smoothly past the midpoint
    expect(mid.y).toBeLessThan(25)
    expect(mid.y).toBeGreaterThan(5)

    // Gentle physical spring cushion (< 2.5px on a 100px move, no jarring bounce)
    const minY = Math.min(...samples.map((p) => p.y))
    expect(minY).toBeLessThan(0)
    expect(minY).toBeGreaterThan(-2.5)
    expect(Math.abs(arrival.y)).toBeLessThan(3)

    // Rests cleanly on exact zero
    expect(end.y).toBe(0)
    expect(end.v).toBe(0)
  })

  it('builds a valid CSS linear() spring easing curve from 0 to 1', () => {
    const { durationMs, easing } = getRestSpringEasing()
    expect(durationMs).toBeGreaterThan(600)
    expect(durationMs).toBeLessThan(1500)
    expect(easing.startsWith('linear(0.0000,')).toBe(true)
    expect(easing.endsWith(',1.0000)')).toBe(true)
  })

  it('staggers the leading edge first in both directions', () => {
    // Scrolling forward (distance > 0): earlier lines above current lead first
    const leadAbove = computeWaveDelayMs(3, 5, 90)
    const current = computeWaveDelayMs(5, 5, 90)
    const trailBelow = computeWaveDelayMs(7, 5, 90)
    expect(leadAbove).toBeLessThan(current)
    expect(current).toBeLessThan(trailBelow)

    // Scrolling backward (distance < 0): lines below current lead first
    const leadBelow = computeWaveDelayMs(7, 5, -90)
    const backCurrent = computeWaveDelayMs(5, 5, -90)
    const trailAbove = computeWaveDelayMs(3, 5, -90)
    expect(leadBelow).toBeLessThan(backCurrent)
    expect(backCurrent).toBeLessThan(trailAbove)
  })

  it('preserves remaining stagger wait and mid-flight velocity on interruption', () => {
    const samples = simulateWaveSpring(90, 0)
    const state = { startedAtMs: 1000, delayMs: 150, samples, animation: null }

    // Interrupted 60ms into a 150ms stagger wait: keeps 90ms remaining wait, holds y=90
    const duringWait = sampleLineState(state, 1060)
    expect(duringWait.y).toBeCloseTo(90, 3)
    expect(duringWait.v).toBe(0)
    expect(duringWait.remainingDelayMs).toBe(90)

    // Interrupted 120ms after motion began: preserves live position and downward speed
    const midFlight = sampleLineState(state, 1270)
    expect(midFlight.remainingDelayMs).toBe(0)
    expect(midFlight.y).toBeGreaterThan(20)
    expect(midFlight.y).toBeLessThan(80)
    expect(midFlight.v).toBeLessThan(-200)
  })

  it('scales motion blur subtly with velocity and caps fast jumps', () => {
    expect(computePeakMotionBlurPx(20)).toBe(0)
    const normalLine = computePeakMotionBlurPx(340)
    expect(normalLine).toBeGreaterThan(1.0)
    expect(normalLine).toBeLessThan(2.0)
    expect(computePeakMotionBlurPx(5000)).toBeCloseTo(3.2, 2)
  })
})

describe('translation arrival spread motion', () => {
  it('uses a critically damped settle spring with fast start and zero overshoot', () => {
    const samples = simulateSettleSpring(100, 0)
    const sampleAt = (seconds: number) =>
      sampleLineState(
        { startedAtMs: 0, delayMs: 0, samples, animation: null },
        seconds * 1000,
      )

    const early = sampleAt(0.1)
    const mid = sampleAt(0.25)
    const end = sampleAt(1.2)

    // Starts fast and decelerates smoothly
    expect(early.y).toBeLessThan(70)
    expect(early.y).toBeGreaterThan(55)
    expect(mid.y).toBeLessThan(25)
    expect(mid.y).toBeGreaterThan(10)

    // Strictly zero overshoot and monotonic descent toward 0
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].y).toBeGreaterThanOrEqual(0)
      expect(samples[i].y).toBeLessThanOrEqual(samples[i - 1].y)
    }

    expect(end.y).toBe(0)
    expect(end.v).toBe(0)
  })

  it('builds a valid monotonic CSS linear() settle easing curve', () => {
    const { durationMs, easing } = getSettleSpringEasing()
    expect(durationMs).toBeGreaterThan(400)
    expect(durationMs).toBeLessThan(1200)
    expect(easing.startsWith('linear(0.0000,')).toBe(true)
    expect(easing.endsWith(',1.0000)')).toBe(true)

    const stops = easing
      .slice('linear('.length, -1)
      .split(',')
      .map((value) => Number(value))
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i]).toBeGreaterThanOrEqual(stops[i - 1] - 0.0001)
      expect(stops[i]).toBeLessThanOrEqual(1)
    }
  })

  it('computes exact zero-jump FLIP invert offsets around the anchor line', () => {
    // Three rows each gaining 30px, plus an untranslated instrumental line (0px)
    const addedHeights = [30, 30, 0, 30]
    // Anchored on row 1: scrollTop increases by prefix(1) + h_1 / 2 = 30 + 15 = 45
    const offsets = computeTranslationInvertOffsets(addedHeights, 45)

    // Row 0 glides up 45px, active row 1 rises gently 15px, rows 2 & 3 glide down 15px
    expect(offsets).toEqual([45, 15, -15, -15])

    // Adjacent gap at t=0 equals original height (difference of offsets cancels added height)
    for (let i = 0; i < addedHeights.length - 1; i++) {
      expect(addedHeights[i] + (offsets[i + 1] - offsets[i])).toBe(0)
    }

    // Clamped at top of song (scrollDelta = 0): row 0 stays put, rows below glide down
    expect(computeTranslationInvertOffsets([30, 30, 30], 0)).toEqual([0, -30, -60])
  })

  it('radiates reveal delay outward from the anchor line and caps distant rows', () => {
    const atAnchor = computeTranslationRevealDelayMs(4, 4)
    const neighborAbove = computeTranslationRevealDelayMs(3, 4)
    const neighborBelow = computeTranslationRevealDelayMs(5, 4)
    const farLine = computeTranslationRevealDelayMs(15, 4)
    const fartherLine = computeTranslationRevealDelayMs(25, 4)

    expect(atAnchor).toBe(70)
    expect(neighborAbove).toBe(neighborBelow)
    expect(neighborAbove).toBeGreaterThan(atAnchor)
    expect(farLine).toBeGreaterThan(neighborAbove)
    expect(fartherLine).toBe(farLine)
  })

  it('runs GPU spread + reveal animations and hands off cleanly if interrupted by push', () => {
    const makeMockEl = () => {
      const animations: Array<{
        keyframes: Keyframe[]
        options: KeyframeAnimationOptions
        currentTime: number
        cancel: ReturnType<typeof vi.fn>
      }> = []
      const el = {
        animate: vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
          const anim = { keyframes, options, currentTime: 0, cancel: vi.fn() }
          animations.push(anim)
          return anim as unknown as Animation
        }),
      } as unknown as HTMLDivElement
      return { el, animations }
    }

    const rows = [makeMockEl(), makeMockEl(), makeMockEl()]
    const translations = [makeMockEl(), makeMockEl(), makeMockEl()]
    const engine = new LineWaveEngine()

    engine.spread(
      [45, 15, -15],
      1,
      rows.map((r) => r.el),
      translations.map((t) => t.el),
      true,
      1000,
    )

    // Every visible row gets a 2-keyframe GPU transform glide and its translation unfolds
    expect(rows[0].animations).toHaveLength(1)
    expect(rows[0].animations[0].keyframes[0]).toEqual({ transform: 'translate3d(0, 45.000px, 0)' })
    expect(rows[2].animations[0].keyframes[0]).toEqual({
      transform: 'translate3d(0, -15.000px, 0)',
    })
    expect(translations[1].animations).toHaveLength(1)
    expect(translations[1].animations[0].options.fill).toBe('backwards')
    expect(translations[1].animations[0].options.delay).toBe(70)
    expect(translations[0].animations[0].options.delay).toBe(98)

    // Interrupt mid-flight at +120ms with a wave push: cancels previous row animation
    // and starts a multi-keyframe velocity-preserving spring without killing reveal fade
    rows[0].animations[0].currentTime = 120
    rows[1].animations[0].currentTime = 120
    rows[2].animations[0].currentTime = 120
    engine.push(
      80,
      2,
      rows.map((r) => r.el),
      1120,
    )

    expect(rows[0].animations[0].cancel).toHaveBeenCalledTimes(1)
    expect(rows[0].animations.length).toBeGreaterThanOrEqual(2)
    expect(rows[0].animations[1].keyframes.length).toBeGreaterThan(2)
    expect(translations[1].animations[0].cancel).not.toHaveBeenCalled()

    // When translations are hidden (`animateRevealOpacity = false`), rows glide without fading text
    const hiddenTranslations = [makeMockEl(), makeMockEl(), makeMockEl()]
    engine.spread(
      [30, 0, -30],
      1,
      rows.map((r) => r.el),
      hiddenTranslations.map((t) => t.el),
      false,
      2000,
    )
    expect(hiddenTranslations[0].animations).toHaveLength(0)
    expect(hiddenTranslations[1].animations).toHaveLength(0)
  })
})

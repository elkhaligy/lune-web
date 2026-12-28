import { describe, expect, it } from 'vitest'
import {
  computePeakMotionBlurPx,
  computeWaveDelayMs,
  getRestSpringEasing,
  sampleLineState,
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

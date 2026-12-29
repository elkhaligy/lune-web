import { describe, expect, it } from 'vitest'
import {
  buildSungRowMask,
  locateVoice,
  type MeasuredLayout,
} from '@/components/SungText'

const WRAPPED_RTL_LAYOUT: MeasuredLayout = {
  width: 400,
  height: 90,
  fontSize: 31,
  rows: [
    { top: 0, height: 42, left: 60, width: 400 },
    { top: 48, height: 42, left: 220, width: 400 },
  ],
  // Word 0 starts on the RIGHT of row 0; word 1 is to its left; word 2 wraps to RIGHT of row 1.
  wordBoxes: [
    { start: 0, end: 5, left: 300, right: 400, rowIndex: 0 },
    { start: 6, end: 11, left: 180, right: 290, rowIndex: 0 },
    { start: 12, end: 18, left: 60, right: 170, rowIndex: 0 },
    { start: 19, end: 25, left: 220, right: 400, rowIndex: 1 },
  ],
  segmentRows: [0, -1, 0, -1, 0, -1, 1],
}

describe('SungText RTL voice location & mask', () => {
  it('sweeps right-to-left across wrapped Arabic rows', () => {
    const start = locateVoice(WRAPPED_RTL_LAYOUT, 25, 0, true)
    const early = locateVoice(WRAPPED_RTL_LAYOUT, 25, 0.1, true)
    const mid = locateVoice(WRAPPED_RTL_LAYOUT, 25, 0.4, true)
    const wrapped = locateVoice(WRAPPED_RTL_LAYOUT, 25, 0.85, true)
    const end = locateVoice(WRAPPED_RTL_LAYOUT, 25, 1, true)

    expect(start.rowIndex).toBe(0)
    expect(start.x).toBe(400)
    expect(early.rowIndex).toBe(0)
    expect(early.x).toBeLessThan(start.x)
    expect(mid.rowIndex).toBe(0)
    expect(mid.x).toBeLessThan(early.x)
    expect(wrapped.rowIndex).toBe(1)
    expect(wrapped.x).toBeGreaterThan(220)
    expect(wrapped.x).toBeLessThan(400)
    expect(end.rowIndex).toBe(1)
    expect(end.x).toBe(220)
  })

  it('uses a 270deg right-to-left linear gradient mask for RTL rows and 90deg for LTR rows', () => {
    const rtlMask = buildSungRowMask({
      voiceX: 280,
      containerWidth: 400,
      edgePx: 34,
      share: 0.3,
      isRtl: true,
    })
    expect(rtlMask.startsWith('linear-gradient(270deg,')).toBe(true)

    const ltrMask = buildSungRowMask({
      voiceX: 120,
      containerWidth: 400,
      edgePx: 34,
      share: 0.3,
      isRtl: false,
    })
    expect(ltrMask.startsWith('linear-gradient(90deg,')).toBe(true)
  })
})

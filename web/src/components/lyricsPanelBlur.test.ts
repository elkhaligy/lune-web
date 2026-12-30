import { describe, expect, it } from 'vitest'
import { computeLyricBlurFilter } from '@/components/LyricsPanel'

describe('computeLyricBlurFilter', () => {
  it('leaves untimed and active lines filter-free', () => {
    expect(computeLyricBlurFilter(null, true)).toBe('none')
    expect(computeLyricBlurFilter(null, false)).toBe('none')
    expect(computeLyricBlurFilter(0, true)).toBe('none')
    expect(computeLyricBlurFilter(0, false)).toBe('none')
  })

  it('progressively blurs inactive lines and keeps distant lines at max blur', () => {
    expect(computeLyricBlurFilter(1, false)).toBe('blur(0.00px)')
    expect(computeLyricBlurFilter(2, false)).toBe('blur(0.80px)')
    expect(computeLyricBlurFilter(3, false)).toBe('blur(1.60px)')
    expect(computeLyricBlurFilter(4, false)).toBe('blur(2.40px)')
    expect(computeLyricBlurFilter(5, false)).toBe('blur(2.50px)')
    expect(computeLyricBlurFilter(6, false)).toBe('blur(2.50px)')
    expect(computeLyricBlurFilter(7, false)).toBe('blur(2.50px)')
    expect(computeLyricBlurFilter(14, false)).toBe('blur(2.50px)')
    expect(computeLyricBlurFilter(40, false)).toBe('blur(2.50px)')
  })

  it('clears blur smoothly on hovered distant lines', () => {
    expect(computeLyricBlurFilter(1, true)).toBe('blur(0.00px)')
    expect(computeLyricBlurFilter(7, true)).toBe('blur(0.00px)')
    expect(computeLyricBlurFilter(20, true)).toBe('blur(0.00px)')
  })
})

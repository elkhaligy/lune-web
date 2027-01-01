import { describe, expect, it } from 'vitest'
import { pollDelayMs } from '@/services/playbackPollingService'

describe('pollDelayMs', () => {
  const playing = { isPlaying: true, positionSeconds: 10, durationSeconds: 200, quietForMs: 0 }

  it('stays quick right after a pause', () => {
    expect(pollDelayMs({ ...playing, isPlaying: false })).toBe(3000)
  })

  it('slows down once Lune has been left idle', () => {
    expect(pollDelayMs({ ...playing, isPlaying: false, quietForMs: 120_000 })).toBe(30_000)
  })

  it('polls every 3s mid-song', () => {
    expect(pollDelayMs(playing)).toBe(3000)
  })

  it('polls sooner as the song ends, but never in a tight loop', () => {
    expect(pollDelayMs({ ...playing, positionSeconds: 199 })).toBe(1500)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { ok } from '@/models/result'

vi.mock('@/repositories/spotifyRepository', () => ({
  findSpotifyPlayback: async () =>
    ok({
      isDeviceActive: false,
      track: null,
      isPlaying: false,
      positionSeconds: 0,
      volume: 0.8,
      capturedAtMs: 1,
    }),
}))

vi.mock('@/devices/clockDevice', () => ({
  nowMs: () => 1,
  isDocumentVisible: () => true,
  startAnimationLoop: () => () => {},
  startInterval: () => () => {},
  startTimeout: () => () => {},
  watchFocus: () => () => {},
  watchVisibility: () => () => {},
}))

vi.mock('@/devices/motionDevice', () => ({
  prefersReducedMotion: () => false,
  watchReducedMotion: () => () => {},
}))

import { playbackBloc } from '@/blocs/playbackBloc'

describe('playbackBloc', () => {
  it('leaves "connecting" once Spotify says nothing is playing', async () => {
    playbackBloc.getState().open('spotify')
    await vi.waitFor(() => expect(playbackBloc.getState().uiState.status).toBe('noDevice'))
    playbackBloc.getState().close()
  })
})

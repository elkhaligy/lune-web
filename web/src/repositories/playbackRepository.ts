import type { AuthMode } from '@/models/auth'
import { err, ok, type Result } from '@/models/result'
import type { PlaybackSnapshot, Track } from '@/models/track'
import type { WordOccurrence } from '@/models/word'
import { findDemoTrack } from '@/repositories/demoRepository'
import {
  findSpotifyPlayback,
  pauseSpotifyPlayback,
  playSpotifySelection,
  resumeSpotifyPlayback,
  seekSpotifyPlayback,
  setSpotifyVolume,
  skipSpotifyNext,
  skipSpotifyPrevious,
} from '@/repositories/spotifyRepository'
import { createWatchers } from '@/repositories/watchers'

export interface LivePlayback {
  readonly mode: AuthMode | null
  readonly isDeviceActive: boolean
  readonly track: Track | null
  readonly isPlaying: boolean
  readonly positionSeconds: number
  readonly durationSeconds: number
  readonly volume: number
  readonly anchorPositionSeconds: number
  readonly anchorTimeMs: number
}

export interface LiveTrackChange {
  readonly mode: AuthMode | null
  readonly track: Track | null
}

const EMPTY_PLAYBACK: LivePlayback = {
  mode: null,
  isDeviceActive: false,
  track: null,
  isPlaying: false,
  positionSeconds: 0,
  durationSeconds: 0,
  volume: 0.8,
  anchorPositionSeconds: 0,
  anchorTimeMs: 0,
}

const DRIFT_SNAP_SECONDS = 1.5
const DRIFT_DEADBAND_SECONDS = 0.04
/** Gently bleed off small poll drift by speeding/slowing clock at most ±15% (never jumps). */
const MAX_DRIFT_SPEED_ADJUST = 0.15
/** Ignore Spotify's eventually-consistent stale fields briefly after an optimistic action. */
const OPTIMISTIC_GUARD_MS = 1400
/** Slightly longer guard when launching a new playlist/song so Spotify settles. */
const TRACK_SWITCH_GUARD_MS = 2200

let current: LivePlayback = EMPTY_PLAYBACK
let pendingDriftSeconds = 0
let lastClockTickMs = 0

let mutationEpoch = 0
let playStateGuardUntilMs = 0
let positionGuardUntilMs = 0
let volumeGuardUntilMs = 0
let volumeBeforeDrag: number | null = null

const playbackWatchers = createWatchers<LivePlayback>()
const trackWatchers = createWatchers<LiveTrackChange>()

function emit(next: LivePlayback): void {
  const prevTrackKey = `${current.mode ?? ''}:${current.track?.id ?? ''}:${current.track?.isAdvertisement ? 'ad' : ''}`
  const nextTrackKey = `${next.mode ?? ''}:${next.track?.id ?? ''}:${next.track?.isAdvertisement ? 'ad' : ''}`
  current = next
  playbackWatchers.tell(current)
  if (prevTrackKey !== nextTrackKey) {
    trackWatchers.tell({ mode: current.mode, track: current.track })
  }
}

export function findPlayback(): LivePlayback {
  return current
}

export function watchPlayback(listener: (playback: LivePlayback) => void): () => void {
  return playbackWatchers.watch(listener)
}

export function watchTrack(listener: (change: LiveTrackChange) => void): () => void {
  return trackWatchers.watch(listener)
}

export function resetPlayback(mode: AuthMode | null, nowMs: number): void {
  pendingDriftSeconds = 0
  lastClockTickMs = nowMs
  mutationEpoch++
  playStateGuardUntilMs = 0
  positionGuardUntilMs = 0
  volumeGuardUntilMs = 0
  volumeBeforeDrag = null

  if (mode === 'demo') {
    const track = findDemoTrack()
    emit({
      mode: 'demo',
      isDeviceActive: true,
      track,
      isPlaying: true,
      positionSeconds: 0,
      durationSeconds: track.durationSeconds,
      volume: 0.82,
      anchorPositionSeconds: 0,
      anchorTimeMs: nowMs,
    })
    return
  }
  emit({
    ...EMPTY_PLAYBACK,
    mode,
    anchorTimeMs: nowMs,
  })
}

export function saveSpotifySnapshot(snapshot: PlaybackSnapshot): void {
  if (current.mode !== 'spotify') return
  const track = snapshot.track
  const isSameTrack = current.track?.id === track?.id
  const now = snapshot.capturedAtMs

  // Respect optimistic guards on the same track so Spotify's eventual consistency
  // never flickers Play/Pause, Seek, or Volume back to stale values.
  const nextIsPlaying =
    isSameTrack && now < playStateGuardUntilMs ? current.isPlaying : snapshot.isPlaying
  const nextVolume =
    isSameTrack && now < volumeGuardUntilMs ? current.volume : snapshot.volume

  let nextPosition = current.positionSeconds
  if (isSameTrack && now < positionGuardUntilMs) {
    pendingDriftSeconds = 0
  } else {
    const diff = snapshot.positionSeconds - current.positionSeconds
    const shouldSnap =
      !isSameTrack || !nextIsPlaying || !current.isPlaying || Math.abs(diff) > DRIFT_SNAP_SECONDS

    if (shouldSnap) {
      nextPosition = snapshot.positionSeconds
      pendingDriftSeconds = 0
    } else if (Math.abs(diff) > DRIFT_DEADBAND_SECONDS) {
      pendingDriftSeconds = diff
    } else {
      pendingDriftSeconds = 0
    }
  }

  lastClockTickMs = now
  emit({
    ...current,
    isDeviceActive: snapshot.isDeviceActive,
    track,
    isPlaying: nextIsPlaying,
    positionSeconds: nextPosition,
    durationSeconds: track?.durationSeconds ?? 0,
    volume: nextVolume,
    anchorPositionSeconds: nextPosition,
    anchorTimeMs: now,
  })
}

export function advancePlaybackClock(nowMs: number): void {
  if (!current.isPlaying || !current.track) {
    lastClockTickMs = nowMs
    return
  }
  const dtSeconds =
    lastClockTickMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - lastClockTickMs) / 1000)) : 0
  lastClockTickMs = nowMs
  if (dtSeconds <= 0) return

  // Smoothly absorb queued Spotify poll drift without ever jumping backward or forward.
  let correction = 0
  if (pendingDriftSeconds !== 0) {
    const maxStep = dtSeconds * MAX_DRIFT_SPEED_ADJUST
    correction = Math.max(-maxStep, Math.min(maxStep, pendingDriftSeconds))
    pendingDriftSeconds -= correction
    if (Math.abs(pendingDriftSeconds) < 0.002) pendingDriftSeconds = 0
  }

  let nextPosition = current.positionSeconds + dtSeconds + correction
  if (current.mode === 'demo' && current.durationSeconds > 0) {
    if (nextPosition >= current.durationSeconds) {
      nextPosition = 0
      pendingDriftSeconds = 0
    }
  } else if (current.durationSeconds > 0) {
    nextPosition = Math.min(nextPosition, current.durationSeconds)
  }

  emit({
    ...current,
    positionSeconds: nextPosition,
    anchorPositionSeconds: nextPosition,
    anchorTimeMs: nowMs,
  })
}

export async function refreshSpotifyPlayback(): Promise<Result<PlaybackSnapshot>> {
  const startedEpoch = mutationEpoch
  const result = await findSpotifyPlayback()
  // Discard stale polls that began before a user-initiated optimistic command.
  if (result.ok && startedEpoch === mutationEpoch) {
    saveSpotifySnapshot(result.data)
  }
  return result
}

export async function toggleLivePlayback(nowMs: number): Promise<Result<void>> {
  const wasPlaying = current.isPlaying
  const epoch = ++mutationEpoch
  playStateGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  lastClockTickMs = nowMs
  emit({
    ...current,
    isPlaying: !wasPlaying,
    anchorPositionSeconds: current.positionSeconds,
    anchorTimeMs: nowMs,
  })
  if (current.mode !== 'spotify') return ok(undefined)

  const result = wasPlaying ? await pauseSpotifyPlayback() : await resumeSpotifyPlayback()
  if (!result.ok && epoch === mutationEpoch) {
    playStateGuardUntilMs = 0
    emit({ ...current, isPlaying: wasPlaying, anchorTimeMs: nowMs })
  }
  return result
}

/** Optimistically pauses if currently playing; rolls back silently on failure. */
export async function pauseLivePlayback(nowMs: number): Promise<boolean> {
  if (!current.isPlaying) return false
  const result = await toggleLivePlayback(nowMs)
  return result.ok
}

export async function resumeLivePlayback(nowMs: number): Promise<void> {
  if (current.isPlaying) return
  await toggleLivePlayback(nowMs)
}

export async function seekLivePlayback(seconds: number, nowMs: number): Promise<Result<void>> {
  const prevPosition = current.positionSeconds
  const clamped = Math.max(0, Math.min(seconds, current.durationSeconds || seconds))
  const epoch = ++mutationEpoch
  positionGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  pendingDriftSeconds = 0
  lastClockTickMs = nowMs
  emit({
    ...current,
    positionSeconds: clamped,
    anchorPositionSeconds: clamped,
    anchorTimeMs: nowMs,
  })
  if (current.mode !== 'spotify') return ok(undefined)

  const result = await seekSpotifyPlayback(clamped)
  if (!result.ok && epoch === mutationEpoch) {
    positionGuardUntilMs = 0
    emit({
      ...current,
      positionSeconds: prevPosition,
      anchorPositionSeconds: prevPosition,
      anchorTimeMs: nowMs,
    })
  }
  return result
}

export async function skipLiveNext(nowMs: number): Promise<Result<void>> {
  const prevPosition = current.positionSeconds
  const wasPlaying = current.isPlaying
  const epoch = ++mutationEpoch
  positionGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  playStateGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  pendingDriftSeconds = 0
  lastClockTickMs = nowMs
  emit({
    ...current,
    positionSeconds: 0,
    isPlaying: true,
    anchorPositionSeconds: 0,
    anchorTimeMs: nowMs,
  })
  if (current.mode === 'demo') return ok(undefined)

  const result = await skipSpotifyNext()
  if (!result.ok && epoch === mutationEpoch) {
    positionGuardUntilMs = 0
    playStateGuardUntilMs = 0
    emit({
      ...current,
      positionSeconds: prevPosition,
      isPlaying: wasPlaying,
      anchorPositionSeconds: prevPosition,
      anchorTimeMs: nowMs,
    })
  }
  return result
}

export async function skipLivePrevious(nowMs: number): Promise<Result<void>> {
  const prevPosition = current.positionSeconds
  const wasPlaying = current.isPlaying
  const epoch = ++mutationEpoch
  positionGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  playStateGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  pendingDriftSeconds = 0
  lastClockTickMs = nowMs
  emit({
    ...current,
    positionSeconds: 0,
    isPlaying: true,
    anchorPositionSeconds: 0,
    anchorTimeMs: nowMs,
  })
  if (current.mode === 'demo') return ok(undefined)

  const result = await skipSpotifyPrevious()
  if (!result.ok && epoch === mutationEpoch) {
    positionGuardUntilMs = 0
    playStateGuardUntilMs = 0
    emit({
      ...current,
      positionSeconds: prevPosition,
      isPlaying: wasPlaying,
      anchorPositionSeconds: prevPosition,
      anchorTimeMs: nowMs,
    })
  }
  return result
}

/** Updates volume instantaneously in memory for 60fps scroll/drag feedback. */
export function previewLiveVolume(delta: number, nowMs: number): number {
  if (volumeBeforeDrag === null) volumeBeforeDrag = current.volume
  const nextVolume = Math.max(0, Math.min(1, current.volume + delta))
  mutationEpoch++
  volumeGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  emit({ ...current, volume: nextVolume })
  return nextVolume
}

/** Commits the latest optimistic volume to Spotify and rolls back on failure. */
export async function commitLiveVolume(nowMs: number): Promise<Result<void>> {
  const targetVolume = current.volume
  const rollbackVolume = volumeBeforeDrag ?? targetVolume
  volumeBeforeDrag = null
  if (current.mode !== 'spotify') return ok(undefined)

  const epoch = mutationEpoch
  volumeGuardUntilMs = nowMs + OPTIMISTIC_GUARD_MS
  const result = await setSpotifyVolume(targetVolume)
  if (!result.ok && epoch === mutationEpoch) {
    volumeGuardUntilMs = 0
    emit({ ...current, volume: rollbackVolume })
  }
  return result
}

/**
 * Starts a Spotify playlist or specific track with an optimistic transition
 * (updates track, playing state, and clock immediately and rolls back on failure).
 */
export async function playLiveSelection(
  params: {
    contextUri?: string
    trackUris?: string[]
    offsetPosition?: number
    positionSeconds?: number
    optimisticTrack?: Track | null
  },
  nowMs: number,
): Promise<Result<void>> {
  const previous = current
  const epoch = ++mutationEpoch
  const startSeconds = Math.max(0, params.positionSeconds ?? 0)
  playStateGuardUntilMs = nowMs + TRACK_SWITCH_GUARD_MS
  positionGuardUntilMs = nowMs + TRACK_SWITCH_GUARD_MS
  pendingDriftSeconds = 0
  lastClockTickMs = nowMs

  if (params.optimisticTrack) {
    emit({
      ...current,
      isDeviceActive: true,
      track: params.optimisticTrack,
      isPlaying: true,
      positionSeconds: startSeconds,
      durationSeconds: params.optimisticTrack.durationSeconds,
      anchorPositionSeconds: startSeconds,
      anchorTimeMs: nowMs,
    })
  } else {
    emit({
      ...current,
      isPlaying: true,
      positionSeconds: startSeconds,
      anchorPositionSeconds: startSeconds,
      anchorTimeMs: nowMs,
    })
  }

  if (current.mode === 'demo') return ok(undefined)

  const result = await playSpotifySelection({
    contextUri: params.contextUri,
    trackUris: params.trackUris,
    offsetPosition: params.offsetPosition,
    positionSeconds: startSeconds,
  })
  if (!result.ok && epoch === mutationEpoch) {
    playStateGuardUntilMs = 0
    positionGuardUntilMs = 0
    emit({ ...previous, anchorTimeMs: nowMs })
    return result
  }

  // When launching a track without full duration metadata (e.g. saved word jump)
  // or an editorial playlist, poll shortly so full track details sync in cleanly.
  if (!params.optimisticTrack || params.optimisticTrack.durationSeconds <= 0) {
    void refreshSpotifyPlayback()
  }
  return result
}

/**
 * Jumps Spotify directly back to the exact song & lyric timestamp where a saved
 * word was discovered. If the song is already playing, seeks directly without
 * restarting the track.
 */
export async function jumpToSongMoment(
  occurrence: WordOccurrence,
  nowMs: number,
): Promise<Result<void>> {
  const targetSeconds = Math.max(0, occurrence.lineStartSeconds ?? 0)

  if (current.track && occurrence.trackId && current.track.id === occurrence.trackId) {
    const seekResult = await seekLivePlayback(targetSeconds, nowMs)
    if (!seekResult.ok) return seekResult
    if (!current.isPlaying) {
      return toggleLivePlayback(nowMs)
    }
    return ok(undefined)
  }

  if (current.mode === 'demo') {
    if (occurrence.trackId === current.track?.id || !occurrence.trackUri) {
      const seekResult = await seekLivePlayback(targetSeconds, nowMs)
      if (!seekResult.ok) return seekResult
      if (!current.isPlaying) {
        return toggleLivePlayback(nowMs)
      }
      return ok(undefined)
    }
    return err('notFound', 'Connect Spotify to jump to other songs.')
  }

  const trackUri =
    occurrence.trackUri || (occurrence.trackId ? `spotify:track:${occurrence.trackId}` : '')
  if (!trackUri) {
    return err('notFound', 'This saved word was captured before song-jump links were added.')
  }

  return playLiveSelection(
    {
      trackUris: [trackUri],
      positionSeconds: targetSeconds,
      optimisticTrack: {
        id: occurrence.trackId || trackUri,
        title: occurrence.song,
        artist: occurrence.artist,
        album: '',
        durationSeconds: 0,
        isAdvertisement: false,
        coverUrl: occurrence.coverUrl,
      },
    },
    nowMs,
  )
}

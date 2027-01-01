/** How often to ask Spotify what is playing; the local clock covers the gaps. */

const PLAYING_POLL_MS = 3000
const PAUSED_POLL_MS = 3000
/** Nothing has played for a while: Lune was probably left open. */
const IDLE_POLL_MS = 30_000
const IDLE_AFTER_MS = 2 * 60_000
const MIN_POLL_MS = 1500
/** Poll just after the song should have ended, so the next one shows quickly. */
const TRACK_END_SLACK_MS = 500

export function pollDelayMs(playback: {
  readonly isPlaying: boolean
  readonly positionSeconds: number
  readonly durationSeconds: number
  /** How long since music last played or the listener came back to Lune. */
  readonly quietForMs: number
}): number {
  if (!playback.isPlaying) {
    return playback.quietForMs >= IDLE_AFTER_MS ? IDLE_POLL_MS : PAUSED_POLL_MS
  }
  if (playback.durationSeconds <= 0) return PLAYING_POLL_MS
  const remainingMs = (playback.durationSeconds - playback.positionSeconds) * 1000
  return Math.max(MIN_POLL_MS, Math.min(PLAYING_POLL_MS, remainingMs + TRACK_END_SLACK_MS))
}

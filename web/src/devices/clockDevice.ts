/** Browser clock, animation frames, timers, and tab visibility. */

export function nowMs(): number {
  return Date.now()
}

export function isDocumentVisible(): boolean {
  return document.visibilityState !== 'hidden'
}

export function watchVisibility(onChange: (visible: boolean) => void): () => void {
  const handler = () => onChange(document.visibilityState !== 'hidden')
  document.addEventListener('visibilitychange', handler)
  return () => document.removeEventListener('visibilitychange', handler)
}

export function startAnimationLoop(onFrame: (timestampMs: number) => void): () => void {
  let frameId = 0
  let active = true

  const tick = (timestampMs: number) => {
    if (!active) return
    onFrame(timestampMs)
    frameId = requestAnimationFrame(tick)
  }

  frameId = requestAnimationFrame(tick)
  return () => {
    active = false
    cancelAnimationFrame(frameId)
  }
}

export function startInterval(intervalMs: number, onTick: () => void): () => void {
  const id = window.setInterval(onTick, intervalMs)
  return () => window.clearInterval(id)
}

export function startTimeout(delayMs: number, onFire: () => void): () => void {
  const id = window.setTimeout(onFire, delayMs)
  return () => window.clearTimeout(id)
}

/**
 * The listeners of one piece of data. A repository that lets blocs follow its data keeps one,
 * gives out `watch` as its `watch…` function, and calls `tell` when the data changes.
 */
export function createWatchers<Value>() {
  const listeners = new Set<(value: Value) => void>()
  return {
    /** Starts telling `listener`. Returns a function that stops. */
    watch(listener: (value: Value) => void): () => void {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    tell(value: Value): void {
      listeners.forEach((listener) => listener(value))
    },
  }
}

/** Safe wrappers around browser localStorage and sessionStorage. */

export function readLocalJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota or privacy mode errors.
  }
}

export function removeLocalKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Ignore storage errors.
  }
}

export function readSessionString(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeSessionString(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Ignore storage errors.
  }
}

export function removeSessionKey(key: string): void {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Ignore storage errors.
  }
}

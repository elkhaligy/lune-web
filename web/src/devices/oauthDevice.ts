/** Browser OAuth PKCE helpers, URL inspection, redirects, and clipboard. */

const PKCE_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

export function generateCodeVerifier(length = 64): string {
  const bytes = new Uint8Array(length)
  window.crypto.getRandomValues(bytes)
  let result = ''
  for (const byte of bytes) {
    result += PKCE_CHARSET[byte % PKCE_CHARSET.length]
  }
  return result
}

export async function computeCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier)
  const digest = await window.crypto.subtle.digest('SHA-256', data)
  const bytes = new Uint8Array(digest)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function getRedirectUri(): string {
  return `${window.location.origin}/callback`
}

export function getAppOriginUrl(): string {
  return window.location.origin
}

export function isLocalhostOrigin(): boolean {
  return window.location.hostname === 'localhost'
}

/**
 * Spotify rejects `http://localhost` redirect URIs and requires `127.0.0.1`.
 * Automatically switch the browser from `localhost` to `127.0.0.1` so the
 * redirect URI and PKCE sessionStorage always stay on `127.0.0.1`.
 */
export function redirectFromLocalhostToLoopback(): boolean {
  if (window.location.hostname !== 'localhost') return false
  const next = new URL(window.location.href)
  next.hostname = '127.0.0.1'
  window.location.replace(next.toString())
  return true
}

export function readOAuthCallbackParams(): { code: string | null; error: string | null } {
  const params = new URLSearchParams(window.location.search)
  return {
    code: params.get('code'),
    error: params.get('error'),
  }
}

export function clearOAuthCallbackParams(): void {
  if (window.location.pathname === '/callback' || window.location.search) {
    window.history.replaceState({}, document.title, '/')
  }
}

export function redirectTo(url: string): void {
  window.location.assign(url)
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export async function readFromClipboard(): Promise<string | null> {
  try {
    const text = await navigator.clipboard.readText()
    return text.trim() || null
  } catch {
    return null
  }
}

import type { PlaylistTracksPage } from '@/models/playlist'

const DB_NAME = 'lune_playlist_cache_v1'
const DB_VERSION = 1
const STORE_NAME = 'playlist_tracks'

export interface CachedPlaylistTracksRecord {
  readonly playlistId: string
  readonly snapshotId: string | null
  readonly page: PlaylistTracksPage
  readonly updatedAtMs: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (dbPromise) return dbPromise

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'playlistId' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        dbPromise = null
        resolve(null)
      }
    } catch {
      dbPromise = null
      resolve(null)
    }
  })

  return dbPromise
}

export async function readCachedPlaylistTracks(
  playlistId: string,
): Promise<CachedPlaylistTracksRecord | null> {
  const db = await openDatabase()
  if (!db) return null

  return new Promise<CachedPlaylistTracksRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const request = store.get(playlistId)
      request.onsuccess = () => {
        const value = request.result as CachedPlaylistTracksRecord | undefined
        resolve(value && value.page ? value : null)
      }
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function writeCachedPlaylistTracks(
  record: CachedPlaylistTracksRecord,
): Promise<void> {
  const db = await openDatabase()
  if (!db) return

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

export async function clearCachedPlaylistTracks(): Promise<void> {
  const db = await openDatabase()
  if (!db) return

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

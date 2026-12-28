import { fetchLrclibExact, searchLrclib, type LrclibRecord } from '@/api/lrclibApi'
import type { Lyrics } from '@/models/lyrics'
import type { Result } from '@/models/result'
import { readLocalJson, removeLocalKey, writeLocalJson } from '@/storage/browserStorage'

const LYRICS_PREFIX = 'lune:lyrics:v1:'
const LYRICS_INDEX_KEY = 'lune:lyrics:index:v1'
const MAX_CACHED_TRACKS = 80

function touchCacheIndex(trackId: string): void {
  const existing = readLocalJson<string[]>(LYRICS_INDEX_KEY)
  const list = Array.isArray(existing) ? existing.filter((id) => id !== trackId) : []
  list.push(trackId)
  while (list.length > MAX_CACHED_TRACKS) {
    const oldest = list.shift()
    if (oldest) removeLocalKey(`${LYRICS_PREFIX}${oldest}`)
  }
  writeLocalJson(LYRICS_INDEX_KEY, list)
}

export function findCachedLyrics(trackId: string): Lyrics | null {
  const cached = readLocalJson<Lyrics>(`${LYRICS_PREFIX}${trackId}`)
  if (cached) touchCacheIndex(trackId)
  return cached
}

export function saveCachedLyrics(trackId: string, lyrics: Lyrics): void {
  touchCacheIndex(trackId)
  writeLocalJson(`${LYRICS_PREFIX}${trackId}`, lyrics)
}

export function findExactLrclibRecord(params: {
  title: string
  artist: string
  album: string
  durationSeconds: number
}): Promise<Result<LrclibRecord | null>> {
  return fetchLrclibExact(params)
}

export function searchLrclibRecords(params: {
  title: string
  artist: string
}): Promise<Result<LrclibRecord[]>> {
  return searchLrclib(params)
}

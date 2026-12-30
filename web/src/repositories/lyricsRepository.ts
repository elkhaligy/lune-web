import { fetchLrclibExact, searchLrclib, type LrclibRecord } from '@/api/lrclibApi'
import type { Lyrics } from '@/models/lyrics'
import type { Result } from '@/models/result'
import { readLocalJson, removeLocalKey, writeLocalJson } from '@/storage/browserStorage'

const LYRICS_PREFIX = 'lune:lyrics:v3:'
const LYRICS_INDEX_KEY = 'lune:lyrics:index:v3'
const MAX_CACHED_TRACKS = 80

function cacheKey(trackId: string, targetLanguage: string): string {
  return `${LYRICS_PREFIX}${targetLanguage.toLowerCase()}:${trackId}`
}

function touchCacheIndex(entryKey: string): void {
  const existing = readLocalJson<string[]>(LYRICS_INDEX_KEY)
  const list = Array.isArray(existing) ? existing.filter((id) => id !== entryKey) : []
  list.push(entryKey)
  while (list.length > MAX_CACHED_TRACKS) {
    const oldest = list.shift()
    if (oldest) removeLocalKey(oldest)
  }
  writeLocalJson(LYRICS_INDEX_KEY, list)
}

export function findCachedLyrics(trackId: string, targetLanguage = 'en'): Lyrics | null {
  const key = cacheKey(trackId, targetLanguage)
  const cached = readLocalJson<Lyrics>(key)
  if (cached) touchCacheIndex(key)
  return cached
}

export function saveCachedLyrics(trackId: string, lyrics: Lyrics, targetLanguage = 'en'): void {
  const key = cacheKey(trackId, targetLanguage)
  touchCacheIndex(key)
  writeLocalJson(key, lyrics)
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

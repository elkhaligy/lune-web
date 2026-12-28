import { err, ok, type Result } from '@/models/result'

export interface LrclibRecord {
  readonly trackName: string
  readonly artistName: string
  readonly duration: number
  readonly syncedLyrics: string | null
  readonly plainLyrics: string | null
}

const NOT_FOUND_CODES = new Set([400, 404])

function parseRecord(raw: Record<string, unknown>): LrclibRecord {
  return {
    trackName: typeof raw.trackName === 'string' ? raw.trackName : '',
    artistName: typeof raw.artistName === 'string' ? raw.artistName : '',
    duration: typeof raw.duration === 'number' ? raw.duration : 0,
    syncedLyrics: typeof raw.syncedLyrics === 'string' ? raw.syncedLyrics : null,
    plainLyrics: typeof raw.plainLyrics === 'string' ? raw.plainLyrics : null,
  }
}

export async function fetchLrclibExact(params: {
  title: string
  artist: string
  album: string
  durationSeconds: number
}): Promise<Result<LrclibRecord | null>> {
  try {
    const query = new URLSearchParams({
      track_name: params.title,
      artist_name: params.artist,
      album_name: params.album,
      duration: String(Math.round(params.durationSeconds)),
    })
    const response = await fetch(`https://lrclib.net/api/get?${query.toString()}`)
    if (NOT_FOUND_CODES.has(response.status)) return ok(null)
    if (!response.ok) {
      return err('network', `LRCLIB returned ${response.status}`, response.status)
    }
    const data = (await response.json()) as unknown
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return ok(parseRecord(data as Record<string, unknown>))
    }
    return ok(null)
  } catch {
    return err('network', 'Could not reach LRCLIB.')
  }
}

export async function searchLrclib(params: {
  title: string
  artist: string
}): Promise<Result<LrclibRecord[]>> {
  try {
    const query = new URLSearchParams({
      track_name: params.title,
      artist_name: params.artist,
    })
    const response = await fetch(`https://lrclib.net/api/search?${query.toString()}`)
    if (NOT_FOUND_CODES.has(response.status)) return ok([])
    if (!response.ok) {
      return err('network', `LRCLIB search returned ${response.status}`, response.status)
    }
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return ok([])
    return ok(
      data
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map(parseRecord),
    )
  } catch {
    return err('network', 'Could not reach LRCLIB.')
  }
}

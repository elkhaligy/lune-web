import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  Heart,
  ListMusic,
  Play,
  RefreshCw,
  Search,
  Volume2,
  X,
} from 'lucide-react'
import { buildPanelGradient, type OverlayOrigin } from '@/components/panelGradient'
import {
  type PlaylistSummary,
  type PlaylistTrack,
  type PlaylistTrackMatch,
  type TextHighlightSpan,
  playlistHue,
  playlistInitials,
} from '@/models/playlist'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import type { CoverPalette } from '@/models/track'

interface PlaylistsWallProps {
  isOpen: boolean
  status: 'idle' | 'loading' | 'loaded' | 'needsReconnect' | 'error'
  error: string | null
  playlists: PlaylistSummary[]
  hasMorePlaylists: boolean
  isLoadingMorePlaylists: boolean
  selectedPlaylist: PlaylistSummary | null
  tracksStatus: 'idle' | 'loading' | 'loaded' | 'needsReconnect' | 'restricted' | 'error'
  tracksError: string | null
  tracks: PlaylistTrack[]
  filteredTracks: PlaylistTrackMatch[]
  totalTracksCount: number
  hasMoreTracks: boolean
  isLoadingMoreTracks: boolean
  filterQuery: string
  trackSearchQuery: string
  trackScanStatus: 'idle' | 'scanning' | 'pausedRateLimit' | 'pausedQuota' | 'done'
  trackScanNotice: string | null
  activeTrackId: string | null
  playingUri: string | null
  playError: string | null
  palette: CoverPalette
  origin: OverlayOrigin | null
  reducedMotion: boolean
  onClose: () => void
  onRefresh: () => void
  onLoadMorePlaylists: () => void
  onSelectPlaylist: (playlist: PlaylistSummary) => void
  onBackToPlaylists: () => void
  onLoadMoreTracks: () => void
  onFilterChange: (query: string) => void
  onTrackSearchChange: (query: string) => void
  onStopTrackScan: () => void
  onResumeTrackScan: () => void
  onPlayPlaylist: (playlist: PlaylistSummary) => void
  onPlayTrack: (item: PlaylistTrack) => void
  onPlaySelectedPlaylist: () => void
  onReconnect: () => void
}

function HighlightedSpans({
  spans,
  dimUnmatched,
  unmatchedClassName,
}: {
  spans: readonly TextHighlightSpan[]
  dimUnmatched: boolean
  unmatchedClassName: string
}) {
  return (
    <>
      {spans.map((span, index) =>
        span.hit ? (
          <span key={index} className="font-bold text-white">
            {span.text}
          </span>
        ) : (
          <span key={index} className={dimUnmatched ? unmatchedClassName : undefined}>
            {span.text}
          </span>
        ),
      )}
    </>
  )
}

const PLAYLIST_PLACEHOLDER_ROWS = [0, 1, 2, 3, 4, 5]
const TRACK_PLACEHOLDER_ROWS = [0, 1, 2, 3, 4, 5, 6]

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/**
 * Album/playlist thumbnail that fades in gently once decoded while reserving its
 * exact square footprint so images never cause layout shifts or abrupt pops.
 */
function FadeCoverImage({
  src,
  alt,
  reducedMotion,
  className,
}: {
  src: string
  alt: string
  reducedMotion: boolean
  className: string
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const isLoaded = loadedSrc === src

  const handleRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && img.complete && img.naturalWidth > 0) {
        setLoadedSrc(src)
      }
    },
    [src],
  )

  return (
    <img
      ref={handleRef}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoadedSrc(src)}
      className={className}
      style={{
        opacity: isLoaded || reducedMotion ? 1 : 0,
        transition: reducedMotion ? 'none' : 'opacity 280ms cubic-bezier(0.2, 0.9, 0.2, 1)',
      }}
    />
  )
}

export function PlaylistArt({
  playlist,
  reducedMotion,
  sizeClass = 'h-12 w-12',
}: {
  playlist: PlaylistSummary
  reducedMotion: boolean
  sizeClass?: string
}) {
  if (playlist.isLikedSongs) {
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400/85 via-fuchsia-400/75 to-rose-400/80 shadow-[0_6px_18px_rgba(0,0,0,0.35)] ring-1 ring-white/20`}
      >
        <Heart className="h-5 w-5 fill-white text-white" />
      </div>
    )
  }
  if (playlist.coverUrl) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden rounded-xl bg-white/[0.06] shadow-[0_6px_18px_rgba(0,0,0,0.35)] ring-1 ring-white/12`}
      >
        <FadeCoverImage
          src={playlist.coverUrl}
          alt={playlist.name}
          reducedMotion={reducedMotion}
          className="h-full w-full object-cover"
        />
      </div>
    )
  }
  const hue = playlistHue(playlist.name)
  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} @container flex shrink-0 items-center justify-center rounded-xl ring-1 ring-white/12`}
      style={{
        background: `linear-gradient(150deg, hsl(${hue} 65% 58%), hsl(${(hue + 40) % 360} 60% 30%))`,
      }}
    >
      <span className="font-display text-[34cqw] text-white/95">
        {playlistInitials(playlist.name)}
      </span>
    </div>
  )
}

/**
 * Floating glass playlists browser matching `MyWordsWall`:
 * Fixed geometry with invisible placeholders during loading and smooth fades
 * as playlists, tracks, and cover art arrive — zero height jumps or hitching.
 */
export function PlaylistsWall({
  isOpen,
  status,
  error,
  playlists,
  hasMorePlaylists,
  isLoadingMorePlaylists,
  selectedPlaylist,
  tracksStatus,
  tracksError,
  tracks,
  filteredTracks,
  totalTracksCount,
  hasMoreTracks,
  isLoadingMoreTracks,
  filterQuery,
  trackSearchQuery,
  trackScanStatus,
  trackScanNotice,
  activeTrackId,
  playingUri,
  playError,
  palette,
  origin,
  reducedMotion,
  onClose,
  onRefresh,
  onLoadMorePlaylists,
  onSelectPlaylist,
  onBackToPlaylists,
  onLoadMoreTracks,
  onFilterChange,
  onTrackSearchChange,
  onStopTrackScan,
  onResumeTrackScan,
  onPlayPlaylist,
  onPlayTrack,
  onPlaySelectedPlaylist,
  onReconnect,
}: PlaylistsWallProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (origin) {
      dialog.style.transformOrigin = `${origin.x - dialog.offsetLeft}px ${origin.y - dialog.offsetTop}px`
    } else {
      dialog.style.transformOrigin = 'calc(100% - 260px) -16px'
    }
  }, [origin, isOpen])

  const normalizedQuery = filterQuery.trim().toLowerCase()
  const filteredPlaylists = normalizedQuery
    ? playlists.filter(
        (playlist) =>
          playlist.name.toLowerCase().includes(normalizedQuery) ||
          playlist.ownerName.toLowerCase().includes(normalizedQuery),
      )
    : playlists

  const fadeAnimation = reducedMotion
    ? 'none'
    : 'lune-word-fade-in 320ms cubic-bezier(0.2, 0.9, 0.2, 1)'
  const drillInAnimation = reducedMotion
    ? 'none'
    : 'lune-drill-in 360ms cubic-bezier(0.2, 0.9, 0.2, 1) both'
  const drillBackAnimation = reducedMotion
    ? 'none'
    : 'lune-drill-back 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both'
  const delayedLoadingFade = reducedMotion
    ? 'none'
    : 'lune-lyrics-in 400ms cubic-bezier(0.2, 0.9, 0.2, 1) 180ms both'
  const itemEnterAnimation = (index: number, disable = false) =>
    reducedMotion || disable
      ? 'none'
      : `lune-item-enter 380ms cubic-bezier(0.2, 0.9, 0.2, 1) ${Math.min(index % 50, 12) * 26}ms both`

  const isLoadingPlaylists = status === 'idle' || status === 'loading'
  const isLoadingTracks = tracksStatus === 'idle' || tracksStatus === 'loading'
  const trimmedTrackQuery = trackSearchQuery.trim()
  const hasTrackSearch = trimmedTrackQuery.length > 0
  const isTrackSearchEnabled = tracksStatus === 'loaded' && tracks.length > 0
  const displayTotalTracks = Math.max(
    tracks.length,
    totalTracksCount,
    selectedPlaylist?.trackCount ?? 0,
  )
  const isTrackQueryRtl = isRightToLeftText(trackSearchQuery)

  return (
    <div
      aria-hidden={!isOpen}
      onClick={onClose}
      className={`lune-animated fixed inset-0 z-50 flex items-start justify-end px-4 pt-[76px] pb-6 sm:px-8 lg:pt-[68px] ${
        isOpen ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        backgroundColor: isOpen ? 'rgba(6, 4, 14, 0.56)' : 'rgba(6, 4, 14, 0)',
        transition: reducedMotion
          ? 'none'
          : 'background-color 400ms cubic-bezier(0.2, 0.9, 0.2, 1)',
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal={isOpen}
        aria-label={selectedPlaylist ? selectedPlaylist.name : 'Spotify playlists'}
        onClick={(event) => event.stopPropagation()}
        className="lune-animated flex h-[calc(100dvh-92px)] lg:h-[min(600px,calc(100dvh-92px))] w-full max-w-[540px] flex-col rounded-[22px] p-5 text-white shadow-[0_28px_80px_rgba(0,0,0,0.68)] backdrop-blur-3xl backdrop-saturate-150"
        style={{
          background: buildPanelGradient(palette),
          opacity: isOpen ? 1 : 0,
          transform: isOpen ? 'scale(1)' : 'scale(0.06)',
          transition: reducedMotion
            ? 'none'
            : isOpen
              ? 'transform 500ms cubic-bezier(0.2, 0.9, 0.2, 1), opacity 180ms ease-out'
              : 'transform 380ms cubic-bezier(0.2, 0.9, 0.2, 1), opacity 220ms ease-in',
        }}
      >
        {/* Fixed-height header so switching between list & detail never shifts the body */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-3">
          {selectedPlaylist ? (
            <div
              key={`header-${selectedPlaylist.id}`}
              className="lune-animated flex min-w-0 items-center gap-3"
              style={{ animation: drillInAnimation }}
            >
              <button
                type="button"
                onClick={onBackToPlaylists}
                aria-label="Back to playlists"
                className="flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/85 transition-colors hover:bg-white/18 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <PlaylistArt
                playlist={selectedPlaylist}
                reducedMotion={reducedMotion}
                sizeClass="h-11 w-11"
              />
              <div className="min-w-0">
                <h2 className="font-display truncate text-lg leading-tight text-white">
                  {selectedPlaylist.name}
                </h2>
                <p className="truncate text-xs text-white/60">
                  {selectedPlaylist.ownerName}
                  {selectedPlaylist.trackCount !== null &&
                    ` · ${selectedPlaylist.trackCount} songs`}
                </p>
              </div>
            </div>
          ) : (
            <div
              key="header-root"
              className="lune-animated min-w-0"
              style={{ animation: drillBackAnimation }}
            >
              <h2 className="font-display text-[24px] leading-tight text-white">Playlists</h2>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {selectedPlaylist ? (
              <button
                type="button"
                disabled={
                  playingUri !== null || (selectedPlaylist.isLikedSongs && tracks.length === 0)
                }
                onClick={onPlaySelectedPlaylist}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-[#1A1030] transition-transform duration-150 hover:bg-white/90 active:scale-95 disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Play
              </button>
            ) : (
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Refresh playlists"
                title="Refresh playlists"
                className="flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/75 transition-colors hover:bg-white/18 hover:text-white"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close playlists"
              title="Back to the song"
              className="flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/80 transition-colors hover:bg-white/18 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Inline playback error notice */}
        {playError && (
          <div
            key={`play-err-${playError}`}
            role="alert"
            className="lune-animated mt-3 shrink-0 rounded-xl bg-rose-500/18 px-3.5 py-2.5 text-xs leading-relaxed text-rose-100 ring-1 ring-rose-300/25"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-error-in 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
            }}
          >
            {playError}
          </div>
        )}

        {/* Reserved search bar in both list & track views so rows never jump across transitions */}
        {!selectedPlaylist ? (
          <div
            className="relative mt-3.5 shrink-0 transition-opacity duration-300"
            style={{
              opacity: status === 'loaded' ? 1 : 0.35,
              pointerEvents: status === 'loaded' ? 'auto' : 'none',
            }}
          >
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="text"
              value={filterQuery}
              disabled={status !== 'loaded'}
              onChange={(event) => onFilterChange(event.target.value)}
              placeholder="Filter playlists…"
              aria-label="Filter playlists"
              className="h-10 w-full rounded-full bg-white/[0.07] pr-9 pl-10 text-sm pointer-coarse:text-base text-white placeholder-white/45 outline-none transition-colors focus:bg-white/[0.12]"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => onFilterChange('')}
                aria-label="Clear playlist filter"
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white/75 transition-colors hover:bg-white/22 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3.5 shrink-0">
            <div
              className="relative transition-opacity duration-300"
              style={{
                opacity: isTrackSearchEnabled ? 1 : 0.35,
                pointerEvents: isTrackSearchEnabled ? 'auto' : 'none',
              }}
            >
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="text"
                value={trackSearchQuery}
                disabled={!isTrackSearchEnabled}
                dir={isTrackQueryRtl ? 'rtl' : 'ltr'}
                onChange={(event) => onTrackSearchChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && trackSearchQuery) {
                    event.stopPropagation()
                    onTrackSearchChange('')
                  }
                }}
                placeholder="Search songs…"
                aria-label="Search songs in playlist"
                className={`h-10 w-full rounded-full bg-white/[0.07] pl-10 text-sm pointer-coarse:text-base text-white placeholder-white/45 outline-none transition-colors focus:bg-white/[0.12] ${
                  hasTrackSearch ? 'pr-24' : 'pr-4'
                } ${isTrackQueryRtl ? 'text-left tracking-normal' : ''}`}
              />
              {hasTrackSearch && (
                <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-white/60 tabular-nums">
                    {filteredTracks.length} / {displayTotalTracks}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTrackSearchChange('')}
                    aria-label="Clear song search"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white/80 transition-colors hover:bg-white/22 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {hasTrackSearch && trackScanStatus === 'scanning' && (
              <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11.5px] text-white/60 tabular-nums">
                <span className="flex min-w-0 items-center gap-2 truncate">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full bg-white/75 ${
                      reducedMotion ? '' : 'animate-pulse'
                    }`}
                  />
                  <span className="truncate">
                    Searching {tracks.length} of {displayTotalTracks} songs…
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onStopTrackScan}
                  className="shrink-0 cursor-pointer font-semibold text-white/85 transition-colors hover:text-white"
                >
                  Stop
                </button>
              </div>
            )}

            {hasTrackSearch &&
              (trackScanStatus === 'pausedRateLimit' || trackScanStatus === 'pausedQuota') && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white/[0.08] px-3 py-2 text-[11.5px] text-white/78">
                  <span className="min-w-0 truncate tabular-nums">
                    Paused at {tracks.length} / {displayTotalTracks}
                    {trackScanNotice ? ` (${trackScanNotice})` : ''}
                  </span>
                  {trackScanStatus === 'pausedRateLimit' && (
                    <button
                      type="button"
                      onClick={onResumeTrackScan}
                      className="shrink-0 cursor-pointer font-bold text-white transition-opacity hover:opacity-85"
                    >
                      Resume
                    </button>
                  )}
                </div>
              )}
          </div>
        )}

        {/* Fixed-flex body with soft top/bottom fade mask & invisible loading placeholders */}
        <div
          className="lune-scroll relative mt-2.5 min-h-0 flex-1 overflow-y-auto pr-1"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
          }}
        >
          {!selectedPlaylist ? (
            isLoadingPlaylists ? (
              <div className="relative">
                {/* Invisible placeholders preserve exact scroll geometry with zero skeleton flicker */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex flex-col gap-1.5 opacity-0 select-none"
                >
                  {PLAYLIST_PLACEHOLDER_ROWS.map((row) => (
                    <div key={row} className="h-[68px] w-full rounded-2xl p-2.5" />
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <p
                    className="font-display lune-animated text-lg text-white/55"
                    style={{ animation: delayedLoadingFade }}
                  >
                    Loading playlists…
                  </p>
                </div>
              </div>
            ) : status === 'needsReconnect' ? (
              <div
                className="lune-animated flex h-full flex-col items-center justify-center px-4 text-center"
                style={{ animation: fadeAnimation }}
              >
                <p className="font-display text-lg text-white">Playlist permission needed</p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/65">
                  {error ??
                    'Reconnect Spotify once so Lune can read your playlists and Liked Songs.'}
                </p>
                <button
                  type="button"
                  onClick={onReconnect}
                  className="mt-5 cursor-pointer rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1A1030] transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  Reconnect Spotify
                </button>
              </div>
            ) : status === 'error' ? (
              <div
                className="lune-animated flex h-full flex-col items-center justify-center px-4 text-center"
                style={{ animation: fadeAnimation }}
              >
                <p className="font-display text-lg text-white">Could not load playlists</p>
                <p className="mt-2 max-w-xs text-sm text-white/65">{error}</p>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/14 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/22"
                >
                  <RefreshCw className="h-4 w-4" />
                  Try again
                </button>
              </div>
            ) : filteredPlaylists.length === 0 ? (
              <div
                className="lune-animated flex h-full items-center justify-center text-sm text-white/60"
                style={{ animation: fadeAnimation }}
              >
                {normalizedQuery ? 'No playlists match your filter.' : 'No playlists found.'}
              </div>
            ) : (
              <div
                key="playlists-loaded"
                className="lune-animated flex flex-col gap-0.5 py-2"
                style={{ animation: normalizedQuery ? 'none' : drillBackAnimation }}
              >
                {filteredPlaylists.map((playlist, index) => {
                  const isStarting = playingUri === playlist.uri
                  return (
                    <div
                      key={playlist.id}
                      style={{ animation: itemEnterAnimation(index, Boolean(normalizedQuery)) }}
                      className="lune-animated group flex min-h-[64px] w-full items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.08]"
                    >
                      <button
                        type="button"
                        disabled={playingUri !== null}
                        onClick={() => onPlayPlaylist(playlist)}
                        aria-label={`Play ${playlist.name}`}
                        title={`Play ${playlist.name}`}
                        className="relative shrink-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60"
                      >
                        <PlaylistArt playlist={playlist} reducedMotion={reducedMotion} />
                        <span
                          className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/50 transition-opacity duration-150 ${
                            isStarting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <Play className="h-4 w-4 fill-white text-white" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectPlaylist(playlist)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold text-white">
                            {playlist.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-white/55">
                            {playlist.ownerName}
                            {playlist.trackCount !== null && ` · ${playlist.trackCount} songs`}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-white/30 transition-transform group-hover:translate-x-0.5 group-hover:text-white/75" />
                      </button>
                    </div>
                  )
                })}

                {hasMorePlaylists && !normalizedQuery && (
                  <button
                    type="button"
                    disabled={isLoadingMorePlaylists}
                    onClick={onLoadMorePlaylists}
                    className="mt-2 w-full cursor-pointer rounded-full bg-white/10 py-2.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/18 disabled:opacity-50"
                  >
                    {isLoadingMorePlaylists ? 'Loading more…' : 'Load more playlists'}
                  </button>
                )}
              </div>
            )
          ) : isLoadingTracks ? (
            <div className="relative">
              {/* Invisible track placeholders keep geometry locked until tracks fade in */}
              <div
                aria-hidden="true"
                className="pointer-events-none flex flex-col gap-1 opacity-0 select-none"
              >
                {TRACK_PLACEHOLDER_ROWS.map((row) => (
                  <div key={row} className="h-[56px] w-full rounded-xl px-2.5 py-2" />
                ))}
              </div>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <p
                  className="font-display lune-animated text-lg text-white/55"
                  style={{ animation: delayedLoadingFade }}
                >
                  Loading tracks…
                </p>
              </div>
            </div>
          ) : tracksStatus === 'needsReconnect' ? (
            <div
              className="lune-animated flex h-full flex-col items-center justify-center px-4 text-center"
              style={{ animation: fadeAnimation }}
            >
              <p className="font-display text-lg text-white">Reconnect required</p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/65">{tracksError}</p>
              <button
                type="button"
                onClick={onReconnect}
                className="mt-5 cursor-pointer rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1A1030]"
              >
                Reconnect Spotify
              </button>
            </div>
          ) : tracksStatus === 'restricted' ? (
            <div
              className="lune-animated flex h-full flex-col items-center justify-center px-4 text-center"
              style={{ animation: fadeAnimation }}
            >
              <p className="font-display text-lg text-white">Track list hidden by Spotify</p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/65">
                {tracksError ??
                  'Spotify restricts reading track lists of editorial and algorithmic playlists on Personal apps, but you can still start playing it right here.'}
              </p>
              <button
                type="button"
                disabled={playingUri !== null}
                onClick={onPlaySelectedPlaylist}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1A1030] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                Play playlist on Spotify
              </button>
            </div>
          ) : tracksStatus === 'error' ? (
            <div
              className="lune-animated flex h-full flex-col items-center justify-center px-4 text-center"
              style={{ animation: fadeAnimation }}
            >
              <p className="font-display text-lg text-white">Could not load tracks</p>
              <p className="mt-2 max-w-xs text-sm text-white/65">{tracksError}</p>
              <button
                type="button"
                onClick={() => onSelectPlaylist(selectedPlaylist)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/14 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/22"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            </div>
          ) : tracks.length === 0 ? (
            <div
              className="lune-animated flex h-full items-center justify-center text-sm text-white/60"
              style={{ animation: fadeAnimation }}
            >
              No playable tracks in this playlist.
            </div>
          ) : hasTrackSearch && filteredTracks.length === 0 ? (
            <div
              className="lune-animated flex h-full flex-col items-center justify-center gap-3 px-4 text-center"
              style={{ animation: fadeAnimation }}
            >
              <p className="text-sm text-white/68">
                {trackScanStatus === 'scanning'
                  ? `No matches in first ${tracks.length} songs yet — checking the rest…`
                  : `No songs match “${trimmedTrackQuery}”.`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hasMoreTracks && trackScanStatus === 'idle' && (
                  <button
                    type="button"
                    onClick={onResumeTrackScan}
                    className="cursor-pointer rounded-full bg-white/16 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/24"
                  >
                    Search remaining {Math.max(0, displayTotalTracks - tracks.length)} songs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onTrackSearchChange('')}
                  className="cursor-pointer rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/18 hover:text-white"
                >
                  Clear search
                </button>
              </div>
            </div>
          ) : (
            <div
              key={`tracks-${selectedPlaylist.id}`}
              className="lune-animated flex flex-col gap-0.5 py-2"
              style={{ animation: hasTrackSearch ? 'none' : drillInAnimation }}
            >
              {filteredTracks.map(({ item, titleSpans, artistSpans }, index) => {
                const isActive = item.track.id === activeTrackId
                const isStarting = playingUri === item.uri
                const titleRtl = isRightToLeftText(item.track.title)
                const artistRtl = isRightToLeftText(item.track.artist)
                const titleArabic = containsArabic(item.track.title)
                const artistArabic = containsArabic(item.track.artist)

                return (
                  <button
                    key={`${item.uri}-${item.position}`}
                    type="button"
                    disabled={playingUri !== null}
                    onClick={() => onPlayTrack(item)}
                    style={{ animation: itemEnterAnimation(index, hasTrackSearch) }}
                    className={`lune-animated group flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors disabled:opacity-65 ${
                      isActive ? 'bg-white/[0.14]' : 'hover:bg-white/[0.09]'
                    }`}
                  >
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                      {item.track.coverUrl ? (
                        <FadeCoverImage
                          src={item.track.coverUrl}
                          alt={item.track.title}
                          reducedMotion={reducedMotion}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/45">
                          <ListMusic className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
                          isActive || isStarting
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isActive ? (
                          <Volume2 className="h-4 w-4 text-white" />
                        ) : (
                          <Play className="h-4 w-4 fill-white text-white" />
                        )}
                      </div>
                    </div>

                    <div className={`min-w-0 flex-1 ${titleRtl || artistRtl ? 'pr-1.5' : ''}`}>
                      <p
                        dir={titleRtl ? 'rtl' : 'ltr'}
                        className={`truncate text-sm font-semibold ${
                          isActive ? 'text-white' : 'text-white/92'
                        } ${titleRtl ? 'text-right' : ''} ${titleArabic ? 'tracking-normal' : ''}`}
                      >
                        <HighlightedSpans
                          spans={titleSpans}
                          dimUnmatched={hasTrackSearch}
                          unmatchedClassName="text-white/65"
                        />
                      </p>
                      <p
                        dir={artistRtl ? 'rtl' : 'ltr'}
                        className={`mt-0.5 truncate text-xs text-white/58 ${
                          artistRtl ? 'text-right' : ''
                        } ${artistArabic ? 'tracking-normal' : ''}`}
                      >
                        <HighlightedSpans
                          spans={artistSpans}
                          dimUnmatched={hasTrackSearch}
                          unmatchedClassName="text-white/48"
                        />
                      </p>
                    </div>

                    <span className="shrink-0 text-xs text-white/45 tabular-nums">
                      {formatDuration(item.track.durationSeconds)}
                    </span>
                  </button>
                )
              })}

              {hasMoreTracks &&
                trackScanStatus !== 'scanning' &&
                trackScanStatus !== 'pausedRateLimit' &&
                trackScanStatus !== 'pausedQuota' && (
                  <button
                    type="button"
                    disabled={isLoadingMoreTracks}
                    onClick={hasTrackSearch ? onResumeTrackScan : onLoadMoreTracks}
                    className="mt-2 w-full cursor-pointer rounded-full bg-white/10 py-2.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/18 disabled:opacity-50"
                  >
                    {isLoadingMoreTracks
                      ? 'Loading more…'
                      : hasTrackSearch
                        ? `Search remaining ${Math.max(0, displayTotalTracks - tracks.length)} songs`
                        : 'Load more songs'}
                  </button>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

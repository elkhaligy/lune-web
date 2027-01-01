import { memo } from 'react'
import { ListMusic, Play } from 'lucide-react'
import { EclipseMark } from '@/components/BrandMark'
import { centerOfButton, type OverlayOrigin } from '@/components/panelGradient'
import { PlaylistArt } from '@/components/PlaylistsWall'
import type { PlaylistSummary } from '@/models/playlist'

interface SpotifyConnectionStageProps {
  status: 'idle' | 'noDevice'
  reducedMotion: boolean
  onOpenPlaylists: (origin: OverlayOrigin) => void
  playlists: readonly PlaylistSummary[]
  playingUri: string | null
  playError: string | null
  onPlayPlaylist: (playlist: PlaylistSummary) => void
  onPreviewPlaylist: (playlist: PlaylistSummary | null) => void
}

const SHELF_SIZE = 8

/**
 * Serene orbiting lunar eclipse stage for initial Spotify connection (`idle`)
 * and connected-but-quiet state (`noDevice`). Delays its entrance by 160ms
 * when connecting so fast refreshes never flash a loader.
 */
export const SpotifyConnectionStage = memo(function SpotifyConnectionStage({
  status,
  reducedMotion,
  onOpenPlaylists,
  playlists,
  playingUri,
  playError,
  onPlayPlaylist,
  onPreviewPlaylist,
}: SpotifyConnectionStageProps) {
  const isConnecting = status === 'idle'

  return (
    <div
      key={status}
      className="lune-animated flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-4 text-center select-none"
      style={{
        animation: reducedMotion
          ? 'none'
          : isConnecting
            ? 'lune-lyrics-in 460ms cubic-bezier(0.2, 0.9, 0.2, 1) 160ms both'
            : 'lune-word-fade-in 380ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
      }}
    >
      {/* Orbiting lunar eclipse centerpiece; `my-auto` on the ends centres without clipping */}
      <div
        className={`relative mt-auto flex shrink-0 items-center justify-center ${
          isConnecting ? 'h-32 w-32' : 'h-16 w-16'
        }`}
      >
        {/* Soft ambient moonlight aura */}
        <div
          aria-hidden="true"
          className={`lune-animated absolute rounded-full bg-white/[0.08] blur-2xl ${isConnecting ? 'h-28 w-28' : 'h-14 w-14'}`}
          style={{
            animation: reducedMotion ? 'none' : 'lune-caption-breath 3.2s ease-in-out infinite',
          }}
        />

        {/* Inner hairline ring */}
        <div
          aria-hidden="true"
          className={`absolute rounded-full border border-white/[0.08] ${isConnecting ? 'h-20 w-20' : 'h-11 w-11'}`}
        />

        {/* Outer orbital ring with luminous gliding satellite dot while connecting */}
        <div
          aria-hidden="true"
          className={`lune-animated absolute rounded-full border border-white/[0.11] ${isConnecting ? 'h-28 w-28' : 'h-16 w-16'}`}
          style={{
            animation:
              reducedMotion || !isConnecting ? 'none' : 'lune-orbit-spin 3.4s linear infinite',
          }}
        >
          {isConnecting && (
            <span className="absolute -top-[3px] left-1/2 h-[6px] w-[6px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]" />
          )}
        </div>

        {/* Center lunar crescent */}
        <EclipseMark size={isConnecting ? 44 : 24} reducedMotion={reducedMotion} />
      </div>

      {isConnecting ? (
        <p
          className="lune-animated mt-6 mb-auto text-[13.5px] font-medium tracking-[0.04em] text-white/55"
          style={{
            animation: reducedMotion ? 'none' : 'lune-caption-breath 2.2s ease-in-out infinite',
          }}
        >
          Listening for Spotify
        </p>
      ) : (
        <>
          <h2 className="font-display mt-3 text-2xl text-white/95 sm:text-[28px]">
            Nothing playing yet
          </h2>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-white/75">
            Start a song on Spotify, or pick a playlist right here.
          </p>
          {playError && (
            <p
              key={playError}
              role="alert"
              className="lune-animated mt-4 max-w-sm rounded-xl bg-rose-500/18 px-3.5 py-2.5 text-xs text-rose-100"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : 'lune-error-in 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
              }}
            >
              {playError}
            </p>
          )}

          {playlists.length > 0 && (
            <ul
              className="mt-6 grid w-full max-w-3xl shrink-0 grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4"
              onPointerLeave={() => onPreviewPlaylist(null)}
            >
              {playlists.slice(0, SHELF_SIZE).map((playlist, index) => (
                <li
                  key={playlist.id}
                  className="lune-animated min-w-0"
                  style={{
                    animation: reducedMotion
                      ? 'none'
                      : `lune-stage-rise 380ms cubic-bezier(0.2, 0.9, 0.2, 1) ${index * 40}ms both`,
                  }}
                >
                  <button
                    type="button"
                    disabled={playingUri !== null}
                    onClick={() => onPlayPlaylist(playlist)}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse') onPreviewPlaylist(playlist)
                    }}
                    onFocus={() => onPreviewPlaylist(playlist)}
                    onBlur={() => onPreviewPlaylist(null)}
                    aria-label={`Play ${playlist.name}`}
                    className={`group flex w-full cursor-pointer flex-col gap-2 rounded-xl text-left outline-none active:scale-[0.97] ${
                      playingUri === playlist.uri ? 'opacity-60' : ''
                    }`}
                  >
                    <span className="lune-animated relative block w-full rounded-xl shadow-[0_8px_22px_rgba(0,0,0,0.5)] transition-[transform,box-shadow] duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_34px_rgba(0,0,0,0.65)] group-focus-visible:ring-2 group-focus-visible:ring-white">
                      <PlaylistArt
                        playlist={playlist}
                        reducedMotion={reducedMotion}
                        sizeClass="aspect-square w-full"
                      />
                      <span
                        aria-hidden="true"
                        className="lune-animated absolute right-2 bottom-2 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-white text-[#14102a] opacity-0 shadow-lg transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                      >
                        <Play className="h-4 w-4 fill-current" />
                      </span>
                    </span>
                    <span dir="auto" className="w-full truncate text-[13px] font-semibold text-white/90">
                      {playlist.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={(event) => onOpenPlaylists(centerOfButton(event))}
            className="mt-6 mb-auto inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#1A1030] shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition-transform duration-150 hover:scale-[1.02] hover:bg-white/92 active:scale-[0.98]"
          >
            <ListMusic className="h-4 w-4" />
            {playlists.length > 0 ? 'All playlists' : 'Browse playlists'}
          </button>
        </>
      )}
    </div>
  )
})

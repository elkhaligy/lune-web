import { useLayoutEffect, useRef } from 'react'
import { Download, Trash2, X } from 'lucide-react'
import { buildPanelGradient, type OverlayOrigin } from '@/components/panelGradient'
import type { CoverPalette } from '@/models/track'
import type { SavedWord } from '@/models/word'

interface MyWordsWallProps {
  isOpen: boolean
  words: SavedWord[]
  exportNotice: string | null
  palette: CoverPalette
  origin: OverlayOrigin | null
  reducedMotion: boolean
  onForgetWord: (word: string) => void
  onExport: () => void
  onClose: () => void
}

/**
 * Floating saved-words popup matching Flutter's `BehindWall` + `MyWordsWall`:
 * Pours out of the top-right Star button on open and retracts smoothly back
 * into it on close while the player behind blurs and dims.
 */
export function MyWordsWall({
  isOpen,
  words,
  exportNotice,
  palette,
  origin,
  reducedMotion,
  onForgetWord,
  onExport,
  onClose,
}: MyWordsWallProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const orderedWords = [...words].reverse()

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (origin) {
      dialog.style.transformOrigin = `${origin.x - dialog.offsetLeft}px ${origin.y - dialog.offsetTop}px`
    } else {
      dialog.style.transformOrigin = 'calc(100% - 135px) -16px'
    }
  }, [origin, isOpen])

  return (
    <div
      aria-hidden={!isOpen}
      onClick={onClose}
      className={`lune-animated fixed inset-0 z-50 flex items-start justify-end px-4 pt-[68px] pb-6 sm:px-8 ${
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
        aria-label="My saved words"
        onClick={(event) => event.stopPropagation()}
        className="lune-animated flex max-h-[min(520px,calc(100vh-92px))] w-full max-w-[620px] flex-col rounded-[22px] p-5 text-white shadow-[0_28px_80px_rgba(0,0,0,0.68)] backdrop-blur-3xl backdrop-saturate-150"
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
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[25px] text-white">My words</h2>
            <p className="mt-0.5 text-sm text-white/60">
              {orderedWords.length === 1
                ? '1 word from your songs'
                : `${orderedWords.length} words from your songs`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close my words"
            title="Back to the song"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/80 transition-colors hover:bg-white/18 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="lune-scroll mt-3 flex-1 overflow-y-auto pr-1"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
          }}
        >
          {orderedWords.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm leading-relaxed text-white/70">
                No words yet.
                <br />
                Click a word in a song to keep it.
              </p>
            </div>
          ) : (
            <div className="grid gap-2.5 py-2 sm:grid-cols-2">
              {orderedWords.map((entry) => (
                <div
                  key={entry.word}
                  className="group flex flex-col justify-between rounded-2xl bg-white/[0.05] p-3.5 transition-colors hover:bg-white/[0.10]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display truncate text-base text-white">{entry.word}</p>
                      <p className="mt-0.5 text-sm font-medium text-white/75">{entry.meaning}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onForgetWord(entry.word)}
                      aria-label={`Remove ${entry.word}`}
                      title="Remove word"
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/50 opacity-100 transition-all hover:bg-white/14 hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {(entry.line || entry.song) && (
                    <div className="mt-2.5 border-t border-white/10 pt-2 text-xs text-white/55">
                      {entry.line && <p className="line-clamp-2 italic">&ldquo;{entry.line}&rdquo;</p>}
                      {entry.song && (
                        <p className="mt-0.5 truncate font-medium text-white/45">{entry.song}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {exportNotice && (
          <p className="mt-3 text-center text-xs font-medium text-white/75">{exportNotice}</p>
        )}

        {orderedWords.length > 0 && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={onExport}
              className="flex h-12 min-w-[240px] cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[#1A1030] transition-transform duration-150 hover:bg-white/92 active:scale-[0.98]"
            >
              <Download className="h-4 w-4" />
              Export as a file
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

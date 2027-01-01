import { useLayoutEffect, useRef } from 'react'
import { Download, Play, Search, Trash2, X } from 'lucide-react'
import { buildPanelGradient, type OverlayOrigin } from '@/components/panelGradient'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import type { CoverPalette } from '@/models/track'
import type { SavedWord, SongWordGroup, WordOccurrence } from '@/models/word'

interface MyWordsWallProps {
  isOpen: boolean
  words: SavedWord[]
  songGroups: SongWordGroup[]
  viewMode: 'all' | 'bySong'
  searchQuery: string
  jumpingKey: string | null
  jumpError: string | null
  exportNotice: string | null
  palette: CoverPalette
  origin: OverlayOrigin | null
  reducedMotion: boolean
  onSearchChange: (query: string) => void
  onViewModeChange: (mode: 'all' | 'bySong') => void
  onJumpToOccurrence: (occurrence: WordOccurrence, key: string) => void
  onForgetWord: (word: string) => void
  onExport: () => void
  onClose: () => void
}

function formatMoment(seconds: number | null): string {
  if (seconds === null || seconds < 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function distinctSongCount(entry: SavedWord): number {
  const keys = new Set(
    entry.occurrences
      .filter((occ) => occ.song || occ.trackId)
      .map((occ) => occ.trackId || `${occ.song}::${occ.artist}`.toLowerCase()),
  )
  return keys.size
}

/** Highlights the saved word directly inside its lyric quote for instant visual context. */
function HighlightedQuote({ line, word }: { line: string; word: string }) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (!escaped) return <>&ldquo;{line}&rdquo;</>
  const regex = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, 'giu')
  const parts: Array<{ text: string; hit: boolean }> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(line)) !== null) {
    const lead = match[1]
    const hitStart = match.index + lead.length
    if (hitStart > lastIndex) {
      parts.push({ text: line.slice(lastIndex, hitStart), hit: false })
    }
    parts.push({ text: match[2], hit: true })
    lastIndex = hitStart + match[2].length
  }
  if (lastIndex < line.length) {
    parts.push({ text: line.slice(lastIndex), hit: false })
  }
  if (parts.length === 0) return <>&ldquo;{line}&rdquo;</>

  return (
    <>
      &ldquo;
      {parts.map((part, idx) =>
        part.hit ? (
          <span key={idx} className="font-semibold not-italic text-white">
            {part.text}
          </span>
        ) : (
          <span key={idx}>{part.text}</span>
        ),
      )}
      &rdquo;
    </>
  )
}

/**
 * Smoked frosted-glass vocabulary dictionary matching `PlaylistsWall`:
 * - Compact borderless word rows with inline meaning & highlighted lyric quotes
 * - Deduplicated multi-song context with 1-click jump back to the exact moment
 * - Instant search + `All` / `By song` segmented views with zero height jump
 */
export function MyWordsWall({
  isOpen,
  words,
  songGroups,
  viewMode,
  searchQuery,
  jumpingKey,
  jumpError,
  exportNotice,
  palette,
  origin,
  reducedMotion,
  onSearchChange,
  onViewModeChange,
  onJumpToOccurrence,
  onForgetWord,
  onExport,
  onClose,
}: MyWordsWallProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const orderedWords = [...words].reverse()
  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredWords = normalizedQuery
    ? orderedWords.filter(
        (entry) =>
          entry.word.toLowerCase().includes(normalizedQuery) ||
          entry.meaning.toLowerCase().includes(normalizedQuery) ||
          entry.occurrences.some(
            (occ) =>
              occ.line.toLowerCase().includes(normalizedQuery) ||
              occ.song.toLowerCase().includes(normalizedQuery) ||
              occ.artist.toLowerCase().includes(normalizedQuery),
          ),
      )
    : orderedWords

  const filteredSongGroups = normalizedQuery
    ? songGroups
        .map((group) => {
          const songMatches =
            group.song.toLowerCase().includes(normalizedQuery) ||
            group.artist.toLowerCase().includes(normalizedQuery)
          const items = songMatches
            ? group.items
            : group.items.filter(
                (item) =>
                  item.word.toLowerCase().includes(normalizedQuery) ||
                  item.meaning.toLowerCase().includes(normalizedQuery) ||
                  item.occurrence.line.toLowerCase().includes(normalizedQuery),
              )
          return { ...group, items }
        })
        .filter((group) => group.items.length > 0)
    : songGroups

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (origin) {
      dialog.style.transformOrigin = `${origin.x - dialog.offsetLeft}px ${origin.y - dialog.offsetTop}px`
    } else {
      dialog.style.transformOrigin = 'calc(100% - 135px) -16px'
    }
  }, [origin, isOpen])

  const viewTransition = reducedMotion
    ? 'none'
    : viewMode === 'bySong'
      ? 'lune-drill-in 320ms cubic-bezier(0.2, 0.9, 0.2, 1) both'
      : 'lune-drill-back 320ms cubic-bezier(0.2, 0.9, 0.2, 1) both'

  const itemAnimation = (index: number) =>
    reducedMotion || Boolean(normalizedQuery)
      ? 'none'
      : `lune-item-enter 360ms cubic-bezier(0.2, 0.9, 0.2, 1) ${Math.min(index, 10) * 24}ms both`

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
        aria-label="My saved words"
        onClick={(event) => event.stopPropagation()}
        className="lune-animated flex h-[calc(100dvh-100px)] w-full max-w-[540px] flex-col rounded-[22px] p-5 text-white shadow-[0_28px_80px_rgba(0,0,0,0.68)] backdrop-blur-3xl backdrop-saturate-150 lg:h-[min(600px,calc(100dvh-92px))]"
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
        {/* Fixed-height header */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2 className="font-display text-[24px] leading-tight text-white">My words</h2>
            {orderedWords.length > 0 && (
              <span className="text-xs font-medium text-white/45 tabular-nums">
                {orderedWords.length}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {orderedWords.length > 0 && (
              <button
                type="button"
                onClick={onExport}
                aria-label="Export words as file"
                title="Export words as a file"
                className="flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/75 transition-colors hover:bg-white/18 hover:text-white"
              >
                <Download className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close my words"
              title="Back to the song"
              className="flex h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 cursor-pointer items-center justify-center rounded-full bg-white/8 text-white/80 transition-colors hover:bg-white/18 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Inline jump error or export notice */}
        {jumpError && (
          <div
            key={`jump-err-${jumpError}`}
            role="alert"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-error-in 340ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
            }}
            className="lune-animated mt-2.5 shrink-0 rounded-xl bg-rose-500/18 px-3.5 py-2 text-xs leading-relaxed text-rose-100"
          >
            {jumpError}
          </div>
        )}
        {exportNotice && (
          <div
            key={`export-notice-${exportNotice}`}
            role="status"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-notice-in 300ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
            }}
            className="lune-animated mt-2.5 shrink-0 rounded-xl bg-white/10 px-3.5 py-2 text-center text-xs font-medium text-white/85"
          >
            {exportNotice}
          </div>
        )}

        {/* Search + segmented All / By song bar */}
        {orderedWords.length > 0 && (
          <div className="mt-3 flex shrink-0 items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Search words or songs…"
                aria-label="Search saved words"
                className="h-9 w-full rounded-full bg-white/[0.07] pr-3.5 pl-9 text-sm pointer-coarse:h-11 pointer-coarse:text-base text-white placeholder-white/45 outline-none transition-colors focus:bg-white/[0.12]"
              />
            </div>

            <div
              role="tablist"
              aria-label="Group saved words"
              className="flex shrink-0 items-center rounded-full bg-white/[0.07] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'all'}
                onClick={() => onViewModeChange('all')}
                className={`h-8 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
                  viewMode === 'all'
                    ? 'bg-white/20 text-white'
                    : 'text-white/60 hover:text-white/90'
                }`}
              >
                All
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'bySong'}
                onClick={() => onViewModeChange('bySong')}
                className={`h-8 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
                  viewMode === 'bySong'
                    ? 'bg-white/20 text-white'
                    : 'text-white/60 hover:text-white/90'
                }`}
              >
                By song
              </button>
            </div>
          </div>
        )}

        {/* Scrollable body with soft top & bottom fade mask */}
        <div
          className="lune-scroll mt-2.5 min-h-0 flex-1 overflow-y-auto pr-1"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 4%, black 93%, transparent 100%)',
          }}
        >
          {orderedWords.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <p className="text-sm leading-relaxed text-white/65">
                No words saved yet.
                <br />
                Press and hold (or right-click) a word while listening to save it with its exact song moment.
              </p>
            </div>
          ) : viewMode === 'all' ? (
            filteredWords.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-white/55">
                No saved words match &ldquo;{searchQuery.trim()}&rdquo;.
              </div>
            ) : (
              <div
                key="words-all"
                className="lune-animated flex flex-col divide-y divide-white/[0.07] py-1"
                style={{ animation: normalizedQuery ? 'none' : viewTransition }}
              >
                {filteredWords.map((entry, index) => {
                  const songsCount = distinctSongCount(entry)
                  return (
                    <div
                      key={entry.word}
                      style={{ animation: itemAnimation(index) }}
                      className="lune-animated group py-3 first:pt-1.5"
                    >
                      {/* Compact single-row Word · Meaning + badge + delete */}
                      <div className="flex items-center justify-between gap-2 px-1.5">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span
                            dir={isRightToLeftText(entry.word) ? 'rtl' : 'ltr'}
                            className={`font-display text-[17px] leading-snug text-white ${
                              containsArabic(entry.word) ? 'font-display-arabic' : ''
                            }`}
                          >
                            {entry.word}
                          </span>
                          <span className="text-[14px] font-medium text-white/65">
                            {entry.meaning}
                          </span>
                          {songsCount > 1 && (
                            <span className="rounded-full bg-white/12 px-2 py-0.5 text-[10px] font-semibold text-white/80">
                              {songsCount} songs
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onForgetWord(entry.word)}
                          aria-label={`Remove ${entry.word}`}
                          title="Remove word"
                          className="flex h-7 w-7 pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:opacity-100! shrink-0 cursor-pointer items-center justify-center rounded-full text-white/38 opacity-100 transition-all hover:bg-white/12 hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Song moment quotes underneath */}
                      {entry.occurrences.length > 0 && (
                        <div className="mt-1.5 flex flex-col gap-0.5">
                          {entry.occurrences.map((occ, occIdx) => {
                            const key = `${entry.word}:${occ.trackId || occ.song}:${occIdx}`
                            const canJump = Boolean(occ.trackId || occ.trackUri)
                            const moment = formatMoment(occ.lineStartSeconds)
                            const isJumping = jumpingKey === key

                            if (!canJump) {
                              return (
                                <div key={key} className="px-1.5 py-1">
                                  {occ.line && (
                                    <p
                                      dir={isRightToLeftText(occ.line) ? 'rtl' : 'ltr'}
                                      className="truncate text-[12.5px] italic text-white/62"
                                    >
                                      <HighlightedQuote line={occ.line} word={entry.word} />
                                    </p>
                                  )}
                                  {occ.song && (
                                    <p className="mt-0.5 truncate text-[11px] text-white/40">
                                      {occ.song}
                                      {occ.artist && ` · ${occ.artist}`}
                                    </p>
                                  )}
                                </div>
                              )
                            }

                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={jumpingKey !== null}
                                onClick={() => onJumpToOccurrence(occ, key)}
                                title={`Play ${occ.song}${moment ? ` at ${moment}` : ''}`}
                                className="group/occ flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.08] disabled:opacity-60"
                              >
                                {occ.coverUrl && (
                                  <img
                                    src={occ.coverUrl}
                                    alt={occ.song}
                                    loading="lazy"
                                    className="h-7 w-7 shrink-0 rounded-md object-cover shadow-sm"
                                  />
                                )}

                                <div className="min-w-0 flex-1">
                                  {occ.line && (
                                    <p
                                      dir={isRightToLeftText(occ.line) ? 'rtl' : 'ltr'}
                                      className="truncate text-[12.5px] italic text-white/68"
                                    >
                                      <HighlightedQuote line={occ.line} word={entry.word} />
                                    </p>
                                  )}
                                  <p className="truncate text-[11px] text-white/44">
                                    {occ.song}
                                    {occ.artist && ` · ${occ.artist}`}
                                  </p>
                                </div>

                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.08] px-2 py-1 text-[11px] font-semibold text-white/80 tabular-nums transition-colors group-hover/occ:bg-white/20 group-hover/occ:text-white ${
                                    isJumping ? 'bg-white/24 text-white' : ''
                                  }`}
                                >
                                  <Play className="h-2.5 w-2.5 fill-current" />
                                  {moment || 'Play'}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          ) : filteredSongGroups.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-white/55">
              No songs match &ldquo;{searchQuery.trim()}&rdquo;.
            </div>
          ) : (
            <div
              key="words-by-song"
              className="lune-animated flex flex-col divide-y divide-white/[0.08] py-1"
              style={{ animation: normalizedQuery ? 'none' : viewTransition }}
            >
              {filteredSongGroups.map((group, groupIndex) => (
                <div
                  key={group.key}
                  style={{ animation: itemAnimation(groupIndex) }}
                  className="lune-animated py-3 first:pt-1.5"
                >
                  {/* Clean song group header */}
                  <div className="flex items-center gap-2.5 px-1.5 pb-2">
                    {group.coverUrl && (
                      <img
                        src={group.coverUrl}
                        alt={group.song}
                        loading="lazy"
                        className="h-9 w-9 shrink-0 rounded-lg object-cover shadow-sm"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{group.song}</p>
                      <p className="truncate text-xs text-white/48">
                        {group.artist ? `${group.artist} · ` : ''}
                        {group.items.length === 1 ? '1 word' : `${group.items.length} words`}
                      </p>
                    </div>
                  </div>

                  {/* Words from this song */}
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((item, idx) => {
                      const key = `song:${group.key}:${item.word}:${idx}`
                      const canJump = Boolean(item.occurrence.trackId || item.occurrence.trackUri)
                      const moment = formatMoment(item.occurrence.lineStartSeconds)
                      const isJumping = jumpingKey === key

                      if (!canJump) {
                        return (
                          <div key={key} className="px-1.5 py-1.5">
                            <div className="flex items-baseline gap-2">
                              <span
                                dir={isRightToLeftText(item.word) ? 'rtl' : 'ltr'}
                                className={`font-display text-sm text-white ${
                                  containsArabic(item.word) ? 'font-display-arabic' : ''
                                }`}
                              >
                                {item.word}
                              </span>
                              <span className="truncate text-xs text-white/65">{item.meaning}</span>
                            </div>
                            {item.occurrence.line && (
                              <p className="mt-0.5 truncate text-[11.5px] italic text-white/48">
                                <HighlightedQuote line={item.occurrence.line} word={item.word} />
                              </p>
                            )}
                          </div>
                        )
                      }

                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={jumpingKey !== null}
                          onClick={() => onJumpToOccurrence(item.occurrence, key)}
                          className="group/row flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.08] disabled:opacity-60"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-2">
                              <span
                                dir={isRightToLeftText(item.word) ? 'rtl' : 'ltr'}
                                className={`font-display text-sm text-white ${
                                  containsArabic(item.word) ? 'font-display-arabic' : ''
                                }`}
                              >
                                {item.word}
                              </span>
                              <span className="truncate text-xs text-white/65">{item.meaning}</span>
                            </div>
                            {item.occurrence.line && (
                              <p className="mt-0.5 truncate text-[11.5px] italic text-white/50">
                                <HighlightedQuote line={item.occurrence.line} word={item.word} />
                              </p>
                            )}
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.08] px-2 py-1 text-[11px] font-semibold text-white/80 tabular-nums transition-colors group-hover/row:bg-white/20 group-hover/row:text-white ${
                              isJumping ? 'bg-white/24 text-white' : ''
                            }`}
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                            {moment || 'Play'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

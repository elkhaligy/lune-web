import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import {
  computeTranslationInvertOffsets,
  LineWaveEngine,
} from '@/components/lineWave'
import { SungText } from '@/components/SungText'
import type { LyricLine, Lyrics, SingingState } from '@/models/lyrics'
import { isRightToLeftText, languageDisplayName } from '@/models/textScript'
import type { WordAnchor } from '@/models/word'
import { APP_MOTION } from '@/theme/tokens'

interface LyricsPanelProps {
  trackKey: string
  status: 'idle' | 'loading' | 'loaded' | 'notFound' | 'error'
  error: string | null
  lyrics: Lyrics | null
  singing: SingingState
  isWordTimed: boolean
  isTranslating: boolean
  translationError: string | null
  showTranslation: boolean
  targetLanguage?: string
  loopedLineIndex: number | null
  isManualScrolling: boolean
  reducedMotion: boolean
  savedWordSet: ReadonlySet<string>
  cleanWordToken: (token: string) => string
  onSelectLine: (lineIndex: number) => void
  onManualScrollChange: (manual: boolean) => void
  onRetryLyrics: () => void
  onRetryTranslation: () => void
  onWordTap: (
    token: string,
    line: string,
    lineStartSeconds: number | null,
    anchor: WordAnchor,
    prevLine?: string,
    nextLine?: string,
  ) => void
}

interface LyricRowProps {
  index: number
  line: LyricLine
  prevLine: string
  nextLine: string
  isTimed: boolean
  isCurrent: boolean
  isPast: boolean
  distance: number | null
  sungShare: number
  isLooped: boolean
  showTranslation: boolean
  reducedMotion: boolean
  savedWordSet: ReadonlySet<string>
  cleanWordToken: (token: string) => string
  onRegisterRef: (index: number, el: HTMLDivElement | null) => void
  onRegisterTranslationRef: (index: number, el: HTMLDivElement | null) => void
  onSelectLine: (index: number) => void
  onWordTap: (
    token: string,
    line: string,
    lineStartSeconds: number | null,
    anchor: WordAnchor,
    prevLine?: string,
    nextLine?: string,
  ) => void
}

const FOLLOW_ALIGNMENT = 0.38
const MAX_BLUR_PX = 2.5
const BLUR_STEP_PX = 0.8
/** Pre-promote visible lines onto compositor layers so frame 0 of a wave never stutters. */
const PROMOTE_WINDOW = 12

/**
 * Computes the depth-of-field blur filter for a lyric row.
 * Keeps `distance === 0` (the 60fps active singing line) filter-free while keeping
 * `distance === 1` and hovered rows at `blur(0.00px)` so `0 <-> 1` never snaps and
 * `1 <-> 2` (or hover) transitions smoothly. Distant lines stay clamped at max blur.
 */
export function computeLyricBlurFilter(distance: number | null, isClear: boolean): string {
  if (distance === null || distance < 1) return 'none'
  const blurPx = isClear ? 0 : Math.min((distance - 1) * BLUR_STEP_PX, MAX_BLUR_PX)
  return `blur(${blurPx.toFixed(2)}px)`
}

/**
 * Memoized single lyric row so 60fps `sungShare` updates ONLY re-render
 * the single active line instead of all 40-80 lines in the song.
 */
const LyricRow = memo(function LyricRow({
  index,
  line,
  prevLine,
  nextLine,
  isTimed,
  isCurrent,
  isPast,
  distance,
  sungShare,
  isLooped,
  showTranslation,
  reducedMotion,
  savedWordSet,
  cleanWordToken,
  onRegisterRef,
  onRegisterTranslationRef,
  onSelectLine,
  onWordTap,
}: LyricRowProps) {
  const [isHovered, setIsHovered] = useState(false)
  const isClear = isCurrent || isHovered || distance === null

  const opacity = isClear
    ? 1
    : isPast
      ? Math.max(0.3, 0.72 - distance * 0.12)
      : Math.max(0.55, 1 - distance * 0.09)
  const blurFilter = computeLyricBlurFilter(distance, isClear)
  const scale = isCurrent || !isTimed ? 1 : 0.86
  const shouldPromote = distance === null || distance <= PROMOTE_WINDOW
  const displayText = line.text.trim() ? line.text : '♪'
  const isRtl = isRightToLeftText(displayText)

  const setRowEl = useCallback(
    (el: HTMLDivElement | null) => {
      onRegisterRef(index, el)
    },
    [onRegisterRef, index],
  )

  const setTranslationEl = useCallback(
    (el: HTMLDivElement | null) => {
      onRegisterTranslationRef(index, el)
    },
    [onRegisterTranslationRef, index],
  )

  const handleWordTap = useCallback(
    (token: string, anchor: WordAnchor) => {
      onWordTap(token, line.text, line.startSeconds, anchor, prevLine, nextLine)
    },
    [onWordTap, line.text, line.startSeconds, prevLine, nextLine],
  )

  return (
    <div
      ref={setRowEl}
      onPointerEnter={(event) => setIsHovered(event.pointerType === 'mouse')}
      onPointerLeave={() => setIsHovered(false)}
      onClick={() => {
        if (line.startSeconds !== null) {
          onSelectLine(index)
        }
      }}
      // Keep visible lines promoted on stable `translate3d(0, 0, 0)` layers so
      // WAAPI springs start on frame 0 without stutter and land without layer pop.
      style={{
        transform: 'translate3d(0, 0, 0)',
        willChange: shouldPromote ? 'transform' : 'auto',
      }}
      className={`py-[13px] ${line.startSeconds !== null ? 'cursor-pointer' : ''}`}
    >
      <div
        className="lune-animated"
        style={{
          opacity,
          filter: blurFilter,
          transition: reducedMotion
            ? 'none'
            : 'opacity 500ms cubic-bezier(0.2, 0.9, 0.2, 1), filter 500ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        <div
          className={`lune-animated ${isRtl ? 'origin-right' : 'origin-left'}`}
          style={{
            transform: `translate3d(0, 0, 0) scale(${scale})`,
            backfaceVisibility: 'hidden',
            transition: reducedMotion
              ? 'none'
              : isCurrent
                ? 'transform 600ms cubic-bezier(0.34, 1.15, 0.4, 1)'
                : 'transform 500ms cubic-bezier(0.2, 0.9, 0.2, 1)',
          }}
        >
          <div className={`flex items-start gap-2.5 ${isRtl ? 'flex-row-reverse' : ''}`}>
            <div className="w-full text-[28px] leading-[1.22] sm:text-[30px] lg:text-[31px]">
              <SungText
                text={displayText}
                sungShare={sungShare}
                isCurrent={isCurrent}
                isPast={isPast}
                savedWordSet={savedWordSet}
                cleanWordToken={cleanWordToken}
                onWordTap={handleWordTap}
              />
            </div>
            {isLooped && (
              <span
                title="Repeating this line"
                className="mt-2 inline-flex shrink-0 items-center rounded-full bg-white/18 px-2 py-0.5 text-[11px] font-semibold text-white"
              >
                Loop
              </span>
            )}
          </div>

          {/* Keeps its layout height so hiding/showing English never shifts lines.
              Padding lives on the measured wrapper so `offsetHeight` matches the
              exact added row height and WAAPI reveal never fights `<p>` opacity. */}
          {line.translation && (
            <div ref={setTranslationEl} className="pt-2">
              <p
                dir={isRightToLeftText(line.translation) ? 'rtl' : 'ltr'}
                className={`text-[17px] leading-[1.35] font-medium text-white/78 sm:text-[18px] lg:text-[20px] ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
                style={{
                  opacity: showTranslation || isHovered ? 1 : 0,
                  transition: reducedMotion ? 'none' : 'opacity 300ms ease-out',
                }}
              >
                {line.translation}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})

export function LyricsPanel({
  trackKey,
  status,
  error,
  lyrics,
  singing,
  isWordTimed,
  isTranslating,
  translationError,
  showTranslation,
  targetLanguage = 'en',
  loopedLineIndex,
  isManualScrolling,
  reducedMotion,
  savedWordSet,
  cleanWordToken,
  onSelectLine,
  onManualScrollChange,
  onRetryLyrics,
  onRetryTranslation,
  onWordTap,
}: LyricsPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<Array<HTMLDivElement | null>>([])
  const translationRefs = useRef<Array<HTMLDivElement | null>>([])
  const waveRef = useRef<LineWaveEngine | null>(null)
  const prevActiveIndexRef = useRef<number | null>(null)
  const prevTrackKeyRef = useRef<string>(trackKey)
  const prevManualRef = useRef<boolean>(isManualScrolling)
  const prevHadLyricsRef = useRef<boolean>(Boolean(lyrics && lyrics.lines.length > 0))
  const prevTranslatedRef = useRef<boolean>(Boolean(lyrics?.isTranslated))
  const showTranslationRef = useRef<boolean>(showTranslation)
  showTranslationRef.current = showTranslation
  const activeIndex = singing.lineIndex

  const getWave = () => {
    if (!waveRef.current) waveRef.current = new LineWaveEngine()
    return waveRef.current
  }

  const registerLineRef = useCallback((index: number, el: HTMLDivElement | null) => {
    lineRefs.current[index] = el
  }, [])

  const registerTranslationRef = useCallback((index: number, el: HTMLDivElement | null) => {
    translationRefs.current[index] = el
  }, [])

  useEffect(() => {
    return () => waveRef.current?.cancelAll()
  }, [])

  // Trim stale line refs & reset wave/scroll cleanly when a new song arrives.
  useLayoutEffect(() => {
    waveRef.current?.cancelAll()
    lineRefs.current.length = lyrics?.lines.length ?? 0
    translationRefs.current.length = lyrics?.lines.length ?? 0
    if (containerRef.current) {
      containerRef.current.scrollTop = 0
    }
  }, [trackKey, lyrics?.lines.length])

  // Exact Lune wave scroll + translation-arrival FLIP spread:
  // - When a line becomes current: jump scrollTop to target, push visible rows
  //   back by `distance`, and let each line glide home on its staggered spring.
  // - When translations arrive for the current track: anchor scroll to keep the
  //   current (or visible) line in view, invert every row back to its exact
  //   pre-translation screen pixel, and glide room open as translations fade in.
  useLayoutEffect(() => {
    const isNewTrack = prevTrackKeyRef.current !== trackKey
    const lineChanged = prevActiveIndexRef.current !== activeIndex
    const resynced = prevManualRef.current && !isManualScrolling
    const hasLyrics = Boolean(lyrics && lyrics.lines.length > 0)
    const isTranslated = Boolean(lyrics?.isTranslated)
    const translationsJustArrived =
      !isNewTrack && prevHadLyricsRef.current && !prevTranslatedRef.current && isTranslated

    prevTrackKeyRef.current = trackKey
    prevActiveIndexRef.current = activeIndex
    prevManualRef.current = isManualScrolling
    prevHadLyricsRef.current = hasLyrics
    prevTranslatedRef.current = isTranslated

    const container = containerRef.current
    if (!container || !lyrics || lyrics.lines.length === 0) return

    if (translationsJustArrived) {
      const addedHeights = lyrics.lines.map(
        (_, index) => translationRefs.current[index]?.offsetHeight ?? 0,
      )
      const totalAdded = addedHeights.reduce((sum, height) => sum + height, 0)
      if (totalAdded > 0) {
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
        const prevScrollTop = container.scrollTop
        let anchorIndex = 0
        let targetTop = prevScrollTop

        if (!isManualScrolling && activeIndex !== null && lineRefs.current[activeIndex]) {
          anchorIndex = activeIndex
          const targetEl = lineRefs.current[activeIndex]
          const rawTarget =
            targetEl.offsetTop -
            container.clientHeight * FOLLOW_ALIGNMENT +
            targetEl.clientHeight * 0.5
          targetTop = Math.max(0, Math.min(maxScroll, Math.round(rawTarget)))
        } else {
          // Keep the reader's focal line anchored during manual scroll or untimed lyrics.
          const focalY = prevScrollTop + container.clientHeight * FOLLOW_ALIGNMENT
          let bestDistance = Number.POSITIVE_INFINITY
          let bestPrefix = 0
          let prefix = 0
          for (let i = 0; i < lyrics.lines.length; i++) {
            const rowEl = lineRefs.current[i]
            const added = addedHeights[i]
            if (rowEl) {
              const oldTop = rowEl.offsetTop - prefix
              const oldHeight = Math.max(0, rowEl.offsetHeight - added)
              const dist = Math.abs(oldTop + oldHeight * 0.5 - focalY)
              if (dist < bestDistance) {
                bestDistance = dist
                anchorIndex = i
                bestPrefix = prefix
              }
            }
            prefix += added
          }
          const rawTarget = prevScrollTop + bestPrefix + (addedHeights[anchorIndex] ?? 0) * 0.5
          targetTop = Math.max(0, Math.min(maxScroll, Math.round(rawTarget)))
        }

        container.scrollTop = targetTop
        const actualScrollDelta = container.scrollTop - prevScrollTop

        if (reducedMotion) {
          waveRef.current?.cancelAll()
          return
        }

        const invertOffsets = computeTranslationInvertOffsets(addedHeights, actualScrollDelta)
        getWave().spread(
          invertOffsets,
          anchorIndex,
          lineRefs.current,
          translationRefs.current,
          showTranslationRef.current,
          Date.now(),
        )
        return
      }
    }

    if (isManualScrolling || activeIndex === null) return
    const targetEl = lineRefs.current[activeIndex]
    if (!targetEl) return

    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
    const rawTarget =
      targetEl.offsetTop - container.clientHeight * FOLLOW_ALIGNMENT + targetEl.clientHeight * 0.5
    const targetTop = Math.max(0, Math.min(maxScroll, Math.round(rawTarget)))
    const prevScrollTop = container.scrollTop

    if (Math.abs(targetTop - prevScrollTop) < 0.5) return

    container.scrollTop = targetTop
    const actualDistance = container.scrollTop - prevScrollTop
    if (Math.abs(actualDistance) < 0.5) return

    if (reducedMotion || isNewTrack || (!lineChanged && !resynced)) {
      waveRef.current?.cancelAll()
      return
    }
    getWave().push(actualDistance, activeIndex, lineRefs.current, Date.now())
  }, [activeIndex, isManualScrolling, reducedMotion, lyrics, trackKey])

  const handleManualScroll = () => {
    waveRef.current?.cancelAll()
    if (!isManualScrolling) {
      onManualScrollChange(true)
    }
  }

  if (status === 'loading') {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center lg:items-start lg:px-14 lg:text-left">
        <p
          className="font-display lune-animated text-2xl text-white/60"
          style={{
            animation: reducedMotion
              ? 'none'
              : 'lune-lyrics-in 500ms cubic-bezier(0.2, 0.9, 0.2, 1) 180ms both',
          }}
        >
          Finding lyrics…
        </p>
      </div>
    )
  }

  if (status === 'notFound') {
    return (
      <div
        className="lune-animated flex h-full flex-col items-center justify-center px-6 text-center lg:items-start lg:px-14 lg:text-left"
        style={{
          animation: reducedMotion
            ? 'none'
            : 'lune-lyrics-in 450ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        <p className="font-display text-2xl text-white/85">No lyrics for this song</p>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-white/60">
          Lyrics come from LRCLIB, a free community library, and it doesn&apos;t have every track
          yet.
        </p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="lune-animated flex h-full flex-col items-center justify-center px-6 text-center lg:items-start lg:px-14 lg:text-left"
        style={{
          animation: reducedMotion
            ? 'none'
            : 'lune-error-in 380ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
        }}
      >
        <p className="font-display text-2xl text-white/85">Could not load lyrics</p>
        <p className="mt-2 max-w-md text-sm text-white/60">{error}</p>
        <button
          type="button"
          onClick={onRetryLyrics}
          className="mt-5 flex cursor-pointer items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    )
  }

  if (!lyrics || lyrics.lines.length === 0) {
    return (
      <div className="flex h-full flex-col items-start justify-center px-6 sm:px-10">
        <p className="font-display text-2xl text-white/60">Waiting for a song…</p>
      </div>
    )
  }

  const languageName = lyrics.dialect?.trim() || languageDisplayName(lyrics.language)
  const targetBadge = targetLanguage.trim().toUpperCase() || 'EN'
  const hasMetadataBadge = Boolean(isWordTimed || languageName)
  const hasNotice = Boolean(hasMetadataBadge || lyrics.translationSource || !lyrics.isTimed || isTranslating || translationError)

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Top status strip: unified quiet glass metadata capsule + status notices */}
      {hasNotice && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 px-6 pb-2 lg:px-14">
          {hasMetadataBadge && (
            <span
              title={
                isWordTimed && languageName
                  ? `Words light up as they are sung · Detected ${languageName}, translated to ${targetBadge}`
                  : languageName
                    ? `Detected ${languageName}, translated to ${targetBadge}`
                    : 'Words light up as they are sung'
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-xs font-medium text-white/75 backdrop-blur-md"
            >
              {isWordTimed && (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Word-synced</span>
                </>
              )}
              {isWordTimed && languageName && <span className="text-white/45">·</span>}
              {languageName && (
                <span
                  className="lune-animated"
                  style={{
                    animation: reducedMotion
                      ? 'none'
                      : `lune-lyrics-in ${APP_MOTION.slowMs}ms ${APP_MOTION.settleCurve}`,
                  }}
                >
                  {languageName} → {targetBadge}
                </span>
              )}
            </span>
          )}
          {lyrics.translationSource && (
            <span
              key={lyrics.translationSource}
              title={
                lyrics.translationSource === 'ai'
                  ? 'This song was translated by AI, so it can make mistakes'
                  : 'AI was not available, so this is a Google translation'
              }
              className="lune-animated inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-xs font-medium text-white/75 backdrop-blur-md"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-lyrics-in ${APP_MOTION.slowMs}ms ${APP_MOTION.settleCurve}`,
              }}
            >
              {lyrics.translationSource === 'ai' ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                  <span className="lune-ai-text">Translated by AI</span>
                </>
              ) : (
                'Google Translate'
              )}
            </span>
          )}
          {!lyrics.isTimed && (
            <span className="inline-flex items-center rounded-full bg-white/8 px-3 py-1 text-xs font-medium text-white/70 backdrop-blur-md">
              Untimed lyrics
            </span>
          )}
          {isTranslating && (
            <span
              className="lune-animated inline-flex items-center rounded-full bg-white/8 px-3 py-1 text-xs font-medium text-white/65 backdrop-blur-md"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `lune-lyrics-in ${APP_MOTION.slowMs}ms ${APP_MOTION.settleCurve}`,
              }}
            >
              Translating…
            </span>
          )}
          {translationError && (
            <button
              key={`tr-err-${translationError}`}
              type="button"
              onClick={onRetryTranslation}
              style={{
                animation: reducedMotion
                  ? 'none'
                  : 'lune-error-in 360ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
              }}
              className="lune-animated inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-white/85 transition-colors hover:bg-white/20"
            >
              <RefreshCw className="h-3 w-3" />
              Translation failed · Try again
            </button>
          )}
        </div>
      )}

      {/* Scrollable lyrics list with soft top/bottom fade mask & left glow room */}
      <div
        ref={containerRef}
        onWheel={handleManualScroll}
        onTouchMove={handleManualScroll}
        className="lune-scroll relative flex-1 overflow-y-auto px-6 lg:px-14"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 12%, black 84%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 12%, black 84%, transparent 100%)',
        }}
      >
        {/* Top & bottom room matching Flutter's 35%/55% so even the first & last lines wave */}
        <div
          key={trackKey}
          className="lune-animated flex flex-col pt-[32vh] pb-[52vh] lg:pt-[35vh] lg:pb-[55vh]"
          style={{
            animation: reducedMotion
              ? 'none'
              : 'lune-lyrics-in 550ms cubic-bezier(0.2, 0.9, 0.2, 1)',
          }}
        >
          {lyrics.lines.map((line, index) => {
            const isCurrent = lyrics.isTimed && index === activeIndex
            const isPast = !lyrics.isTimed || (activeIndex !== null && index < activeIndex)
            const distance = lyrics.isTimed ? Math.abs(index - (activeIndex ?? -1)) : null
            const lineSungShare = isCurrent ? singing.sungShare : isPast ? 1 : 0

            return (
              <LyricRow
                key={index}
                index={index}
                line={line}
                prevLine={lyrics.lines[index - 1]?.text ?? ''}
                nextLine={lyrics.lines[index + 1]?.text ?? ''}
                isTimed={lyrics.isTimed}
                isCurrent={isCurrent}
                isPast={isPast}
                distance={distance}
                sungShare={lineSungShare}
                isLooped={loopedLineIndex === index}
                showTranslation={showTranslation}
                reducedMotion={reducedMotion}
                savedWordSet={savedWordSet}
                cleanWordToken={cleanWordToken}
                onRegisterRef={registerLineRef}
                onRegisterTranslationRef={registerTranslationRef}
                onSelectLine={onSelectLine}
                onWordTap={onWordTap}
              />
            )
          })}
        </div>
      </div>

      {/* Floating Sync pill with smooth fade + rise animation */}
      {lyrics.isTimed && (
        <div
          aria-hidden={!isManualScrolling}
          className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center"
        >
          <button
            type="button"
            tabIndex={isManualScrolling ? 0 : -1}
            onClick={() => onManualScrollChange(false)}
            className={`lune-animated cursor-pointer rounded-full bg-white/18 px-5 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur-md hover:bg-white/28 ${
              isManualScrolling ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{
              opacity: isManualScrolling ? 1 : 0,
              transform: isManualScrolling
                ? 'translateY(0px) scale(1)'
                : 'translateY(10px) scale(0.92)',
              transition: reducedMotion
                ? 'none'
                : 'opacity 260ms cubic-bezier(0.2, 0.9, 0.2, 1), transform 300ms cubic-bezier(0.2, 0.9, 0.2, 1), background-color 150ms ease',
            }}
          >
            Sync
          </button>
        </div>
      )}
    </div>
  )
}

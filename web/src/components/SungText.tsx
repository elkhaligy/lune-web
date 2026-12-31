import { memo, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { LongPressEventType, useLongPress } from 'use-long-press'
import { containsArabic, isRightToLeftText, splitLyricSegments } from '@/models/textScript'
import type { WordAnchor } from '@/models/word'

interface SungTextProps {
  text: string
  sungShare: number
  isCurrent: boolean
  isPast: boolean
  savedWordSet: ReadonlySet<string>
  cleanWordToken: (token: string) => string
  onWordTap: (token: string, anchor: WordAnchor, pausesSong: boolean) => void
}

export interface VisualRow {
  top: number
  height: number
  width: number
  left: number
}

export interface WordBox {
  start: number
  end: number
  left: number
  right: number
  rowIndex: number
}

export interface MeasuredLayout {
  width: number
  height: number
  fontSize: number
  rows: VisualRow[]
  wordBoxes: WordBox[]
  /** Visual row index for each segment in `segments` (-1 for spaces). */
  segmentRows: number[]
}

// Constants matching Flutter's `sung_text.dart` soft edge & single travelling halo
const EDGE_PER_FONT_SIZE = 1.1
const GLOW_WIDTH_PER_FONT_SIZE = 2.8
const GLOW_PAD = 40

/**
 * Maps `share` (0..1 letter share from Lune's syllable/word-timing algorithm)
 * to the exact pixel coordinate of that letter inside the measured word boxes,
 * sweeping left-to-right for LTR and right-to-left for RTL across wrapped rows.
 */
export function locateVoice(
  layout: MeasuredLayout,
  textLength: number,
  share: number,
  isRtl = false,
): { rowIndex: number; x: number; rowCenterY: number } {
  const { rows, wordBoxes } = layout
  if (rows.length === 0 || wordBoxes.length === 0 || textLength <= 0) {
    const x = isRtl ? layout.width * (1 - share) : share * layout.width
    return { rowIndex: 0, x, rowCenterY: layout.height / 2 }
  }

  const letterPos = share * textLength
  const atRow = (rowIndex: number, x: number) => {
    const row = rows[rowIndex] ?? rows[0]
    return { rowIndex, x, rowCenterY: row.top + row.height / 2 }
  }
  const startOf = (box: WordBox) => (isRtl ? box.right : box.left)
  const endOf = (box: WordBox) => (isRtl ? box.left : box.right)

  const first = wordBoxes[0]
  if (letterPos <= first.start) {
    return atRow(first.rowIndex, startOf(first))
  }

  for (let i = 0; i < wordBoxes.length; i++) {
    const box = wordBoxes[i]
    if (letterPos <= box.end) {
      const span = Math.max(1, box.end - box.start)
      const f = Math.max(0, Math.min(1, (letterPos - box.start) / span))
      const startX = startOf(box)
      const endX = endOf(box)
      return atRow(box.rowIndex, startX + (endX - startX) * f)
    }

    const next = wordBoxes[i + 1]
    if (next && letterPos < next.start) {
      const gap = Math.max(1, next.start - box.end)
      const f = Math.max(0, Math.min(1, (letterPos - box.end) / gap))
      if (next.rowIndex === box.rowIndex) {
        const fromX = endOf(box)
        const toX = startOf(next)
        return atRow(box.rowIndex, fromX + (toX - fromX) * f)
      }
      return f < 0.5 ? atRow(box.rowIndex, endOf(box)) : atRow(next.rowIndex, startOf(next))
    }
  }

  const last = wordBoxes[wordBoxes.length - 1]
  return atRow(last.rowIndex, endOf(last))
}

/**
 * Builds the CSS linear-gradient mask revealing sung text along the line's
 * reading direction (`90deg` left-to-right for LTR, `270deg` right-to-left for RTL).
 */
export function buildSungRowMask(params: {
  voiceX: number
  containerWidth: number
  edgePx: number
  share: number
  isRtl: boolean
}): string {
  const { voiceX, containerWidth, edgePx, share, isRtl } = params
  const angle = isRtl ? '270deg' : '90deg'
  const progressFromEdge = isRtl ? containerWidth - voiceX : voiceX
  const fromPx = progressFromEdge - edgePx * (1 - share)
  return `linear-gradient(${angle}, #fff 0px, #fff ${Math.max(0, fromPx).toFixed(2)}px, rgba(255,255,255,0.69) ${(fromPx + edgePx * 0.45).toFixed(2)}px, rgba(255,255,255,0) ${(fromPx + edgePx).toFixed(2)}px)`
}

/**
 * Exact web port of Lune's `SungText` (`sung_text.dart`):
 * 1. Base unsung text (`rgba(255,255,255,0.42)`) + saved-word underlines.
 * 2. Lit white text masked row-by-row with a continuous `1.1 * fontSize` soft
 *    gradient edge sliding pixel-by-pixel with the voice (LTR or RTL).
 * 3. ONE continuous traveling radial-ellipse light halo (`2.8 * fontSize` wide)
 *    isolated to the active visual row so words above/below never light up.
 */
export const SungText = memo(function SungText({
  text,
  sungShare,
  isCurrent,
  isPast,
  savedWordSet,
  cleanWordToken,
  onWordTap,
}: SungTextProps) {
  const segments = useMemo(() => splitLyricSegments(text), [text])
  const isRtl = isRightToLeftText(text)
  const isArabic = containsArabic(text)
  const containerRef = useRef<HTMLDivElement>(null)
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([])
  const [layout, setLayout] = useState<MeasuredLayout | null>(null)

  // Only measure word boxes when this line is active (saves 40-80 ResizeObservers!).
  useLayoutEffect(() => {
    if (!isCurrent) return
    const container = containerRef.current
    if (!container) return

    const measure = () => {
      const rowMap: VisualRow[] = []
      const rawWords: Array<{
        segIndex: number
        start: number
        end: number
        left: number
        right: number
        top: number
        height: number
      }> = []

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i]
        if (!seg.isWord) continue
        const el = wordRefs.current[i]
        if (!el) continue

        const left = el.offsetLeft
        const top = el.offsetTop
        const width = el.offsetWidth
        const height = el.offsetHeight
        rawWords.push({
          segIndex: i,
          start: seg.start,
          end: seg.end,
          left,
          right: left + width,
          top,
          height,
        })

        const existing = rowMap.find((r) => Math.abs(r.top - top) < height * 0.5)
        if (existing) {
          existing.left = Math.min(existing.left, left)
          existing.width = Math.max(existing.width, left + width)
          existing.height = Math.max(existing.height, height)
        } else {
          rowMap.push({ top, height, left, width: left + width })
        }
      }

      rowMap.sort((a, b) => a.top - b.top)
      const segmentRows = Array<number>(segments.length).fill(-1)
      const wordBoxes: WordBox[] = []

      for (const item of rawWords) {
        let bestRow = 0
        let bestDist = Number.POSITIVE_INFINITY
        for (let r = 0; r < rowMap.length; r++) {
          const dist = Math.abs(rowMap[r].top - item.top)
          if (dist < bestDist) {
            bestDist = dist
            bestRow = r
          }
        }
        segmentRows[item.segIndex] = bestRow
        wordBoxes.push({
          start: item.start,
          end: item.end,
          left: item.left,
          right: item.right,
          rowIndex: bestRow,
        })
      }

      const firstRowHeight = rowMap[0]?.height ?? 38
      const fontSize = Math.max(20, firstRowHeight / (isArabic ? 1.4 : 1.24))

      setLayout({
        width: container.offsetWidth,
        height: container.offsetHeight,
        fontSize,
        rows: rowMap,
        wordBoxes,
        segmentRows,
      })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [segments, isCurrent, isArabic])

  const triggerLookup = (element: Element, token: string) => {
    const rect = element.getBoundingClientRect()
    // Translating a word of the line being sung pauses the song to read it.
    onWordTap(token, { x: rect.left + rect.width / 2, y: rect.top - 10 }, isCurrent)
  }

  // Touch screens have no right click (iOS sends none on a long press).
  const hasLongPressed = useRef(false)
  const bindLongPress = useLongPress<HTMLSpanElement>(
    (event, { context }) => {
      hasLongPressed.current = true
      triggerLookup(event.target as Element, context as string)
    },
    { detect: LongPressEventType.Touch, threshold: 450, cancelOnMovement: 12 },
  )

  // The click that ends a long press must not also play the line.
  const swallowLongPressClick = (event: MouseEvent) => {
    if (!hasLongPressed.current) return
    hasLongPressed.current = false
    event.stopPropagation()
  }

  const share = isCurrent ? Math.max(0, Math.min(1, sungShare)) : isPast ? 1 : 0
  const showActiveLayers = isCurrent && share > 0 && share < 1 && layout !== null
  const voice = showActiveLayers ? locateVoice(layout, text.length, share, isRtl) : null

  const edgePx = (layout?.fontSize ?? 31) * EDGE_PER_FONT_SIZE
  const glowHalfW = ((layout?.fontSize ?? 31) * GLOW_WIDTH_PER_FONT_SIZE) / 2
  const glowHalfH = ((layout?.rows[voice?.rowIndex ?? 0]?.height ?? 38) / 2) + GLOW_PAD
  const glowOpacity = Math.max(0, Math.min(1, Math.min(share, 1 - share) * 8))

  return (
    <div
      ref={containerRef}
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`font-display relative inline-block w-full ${isArabic ? 'font-display-arabic' : ''} ${
        isRtl ? 'text-right' : 'text-left'
      }`}
    >
      {/* Layer 1: Base text (unsung or fully lit when not mid-line) + interactive word targets */}
      <div
        className="relative"
        style={{
          color:
            !isCurrent && isPast
              ? '#FFFFFF'
              : isCurrent && share >= 1
                ? '#FFFFFF'
                : 'rgba(255, 255, 255, 0.42)',
          transition: isCurrent ? 'none' : 'color 300ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        {segments.map((segment, index) => {
          if (!segment.isWord) {
            return <span key={index}>{segment.value}</span>
          }
          const isSaved = savedWordSet.has(cleanWordToken(segment.value))
          return (
            <span
              key={index}
              ref={
                isCurrent
                  ? (el) => {
                      wordRefs.current[index] = el
                    }
                  : undefined
              }
              {...bindLongPress(segment.value)}
              onClick={swallowLongPressClick}
              onContextMenu={(event) => {
                event.preventDefault()
                triggerLookup(event.currentTarget, segment.value)
              }}
              className={`relative inline-block rounded-[6px] transition-[background-color,box-shadow] duration-150 [-webkit-touch-callout:none] pointer-coarse:select-none hover:bg-white/18 hover:shadow-[0_0_0_3px_rgba(255,255,255,0.18)] ${
                isSaved
                  ? 'underline decoration-white/55 decoration-[3px] underline-offset-[5px]'
                  : ''
              }`}
            >
              {segment.value}
            </span>
          )
        })}
      </div>

      {/* Layer 2: Lit pure-white text masked per visual row with a continuous soft edge */}
      {showActiveLayers && voice && layout && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
          {layout.rows.map((row, rowIdx) => {
            if (rowIdx > voice.rowIndex) return null
            const isPastRow = rowIdx < voice.rowIndex
            const mask = isPastRow
              ? undefined
              : buildSungRowMask({
                  voiceX: voice.x,
                  containerWidth: layout.width,
                  edgePx,
                  share,
                  isRtl,
                })

            return (
              <div
                key={rowIdx}
                className="absolute inset-0 text-white"
                style={{
                  clipPath: `inset(${row.top - 2}px 0px ${Math.max(0, layout.height - (row.top + row.height + 2))}px 0px)`,
                  maskImage: mask,
                  WebkitMaskImage: mask,
                }}
              >
                {segments.map((segment, index) =>
                  segment.isWord ? (
                    <span key={index} className="inline-block">
                      {segment.value}
                    </span>
                  ) : (
                    <span key={index}>{segment.value}</span>
                  ),
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Layer 3: ONE continuous radial-ellipse light halo traveling with the voice.
          Only the active visual row is visible here so words on rows above/below
          never light up from the vertical bleed of the halo (matches sung_text.dart). */}
      {showActiveLayers && voice && layout && glowOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute select-none text-white"
          style={{
            top: -GLOW_PAD,
            left: -GLOW_PAD,
            right: -GLOW_PAD,
            bottom: -GLOW_PAD,
            padding: GLOW_PAD,
            opacity: glowOpacity,
            willChange: 'opacity',
            textShadow:
              '0 0 12px rgba(255, 255, 255, 0.78), 0 0 24px rgba(255, 255, 255, 0.36)',
            maskImage: `radial-gradient(${glowHalfW.toFixed(1)}px ${glowHalfH.toFixed(1)}px at ${(voice.x + GLOW_PAD).toFixed(2)}px ${(voice.rowCenterY + GLOW_PAD).toFixed(1)}px, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.45) 45%, rgba(255,255,255,0) 100%)`,
            WebkitMaskImage: `radial-gradient(${glowHalfW.toFixed(1)}px ${glowHalfH.toFixed(1)}px at ${(voice.x + GLOW_PAD).toFixed(2)}px ${(voice.rowCenterY + GLOW_PAD).toFixed(1)}px, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.45) 45%, rgba(255,255,255,0) 100%)`,
          }}
        >
          {segments.map((segment, index) =>
            segment.isWord ? (
              <span
                key={index}
                className="inline-block"
                style={{
                  visibility:
                    layout.segmentRows[index] === voice.rowIndex ? 'visible' : 'hidden',
                }}
              >
                {segment.value}
              </span>
            ) : (
              <span key={index}>{segment.value}</span>
            ),
          )}
        </div>
      )}
    </div>
  )
})

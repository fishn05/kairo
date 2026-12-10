import { animated, useSpring } from '@react-spring/web'
import { type MouseEvent, useEffect, useMemo, useRef } from 'react'
import type { TimelineBlock } from '../../../shared/contracts/simulation'
import { processColor } from '../process-colors'

export interface TimelineChartProps {
  timeline: TimelineBlock[]
  mode?: 'compact' | 'expanded'
  playhead?: number | null
  maxTime?: number
  processIds?: string[]
  arrivals?: Record<string, number>
  onSeek?: (time: number) => void
  highlightedProcessId?: string | null
  onHoverProcess?: (processId: string | null) => void
}

function compareProcessId(a: string, b: string): number {
  const numA = Number(a.slice(1))
  const numB = Number(b.slice(1))
  if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB
  return a.localeCompare(b)
}

function normalizeTimeline(timeline: TimelineBlock[]): TimelineBlock[] {
  if (timeline.length === 0) return []
  const sorted = [...timeline].sort((a, b) => a.start - b.start || a.end - b.end)
  const normalized: TimelineBlock[] = []
  let cursor = 0

  for (const block of sorted) {
    if (block.end <= block.start) continue
    if (block.start > cursor) {
      normalized.push({ processId: null, start: cursor, end: block.start })
    }
    normalized.push(block)
    cursor = Math.max(cursor, block.end)
  }

  return normalized
}

function computeTicks(_blocks: TimelineBlock[], totalTime: number): number[] {
  if (totalTime <= 0) return [0]
  if (totalTime <= 40) {
    return Array.from({ length: totalTime + 1 }, (_, i) => i)
  }

  // Thin out intermediate ticks when totalTime is very large so labels remain legible.
  const step = Math.ceil(totalTime / 20)
  const thinned = new Set<number>([0, totalTime])
  for (let t = step; t < totalTime; t += step) {
    thinned.add(t)
  }
  return Array.from(thinned).sort((a, b) => a - b)
}

function blockLabel(block: TimelineBlock): string {
  const name = block.processId ?? 'Idle'
  return `${name} ${block.start}–${block.end}`
}

function computeWaitIntervals(
  blocks: TimelineBlock[],
  arrivals?: Record<string, number>,
): Map<string, Array<{ start: number; end: number }>> {
  const byProcess = new Map<string, TimelineBlock[]>()
  for (const block of blocks) {
    if (!block.processId) continue
    const list = byProcess.get(block.processId) ?? []
    list.push(block)
    byProcess.set(block.processId, list)
  }

  const waits = new Map<string, Array<{ start: number; end: number }>>()
  for (const [pid, procBlocks] of byProcess.entries()) {
    const sorted = [...procBlocks].sort((a, b) => a.start - b.start || a.end - b.end)
    const arrival = arrivals?.[pid]
    let cursor = arrival !== undefined ? arrival : sorted[0].start
    const intervals: Array<{ start: number; end: number }> = []

    for (const block of sorted) {
      if (block.start > cursor) {
        intervals.push({ start: cursor, end: block.start })
      }
      cursor = Math.max(cursor, block.end)
    }

    if (intervals.length > 0) {
      waits.set(pid, intervals)
    }
  }
  return waits
}

function computeProcessStarts(
  blocks: TimelineBlock[],
  arrivals?: Record<string, number>,
): Map<string, number> {
  const starts = new Map<string, number>()
  for (const block of blocks) {
    if (!block.processId) continue
    const prev = starts.get(block.processId)
    if (prev === undefined || block.start < prev) {
      starts.set(block.processId, block.start)
    }
  }
  if (arrivals) {
    for (const [pid, arrivalTime] of Object.entries(arrivals)) {
      if (arrivalTime >= 0) {
        starts.set(pid, arrivalTime)
      }
    }
  }
  return starts
}

export function TimelineChart({
  timeline,
  mode = 'compact',
  playhead = null,
  maxTime,
  processIds,
  arrivals,
  onSeek,
  highlightedProcessId = null,
  onHoverProcess,
}: TimelineChartProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const tracksRef = useRef<HTMLDivElement>(null)
  const blocks = useMemo(() => normalizeTimeline(timeline), [timeline])

  const totalTime = useMemo(() => {
    const timelineMax = blocks.reduce((max, b) => Math.max(max, b.end), 0)
    if (maxTime !== undefined) return Math.max(maxTime, timelineMax, 0)
    return timelineMax
  }, [blocks, maxTime])

  const rows = useMemo(() => {
    if (mode === 'compact') {
      return [{ id: 'cpu', label: 'CPU', match: (_block: TimelineBlock) => true }]
    }
    const ids =
      processIds && processIds.length > 0
        ? [...processIds]
        : Array.from(
            new Set(blocks.map((b) => b.processId).filter((id): id is string => id !== null)),
          ).sort(compareProcessId)

    return [
      ...ids.map((id) => ({
        id,
        label: id,
        match: (block: TimelineBlock) => block.processId === id,
      })),
      {
        id: 'idle',
        label: 'Idle',
        match: (block: TimelineBlock) => block.processId === null,
      },
    ]
  }, [mode, processIds, blocks])

  const ticks = useMemo(() => computeTicks(blocks, totalTime), [blocks, totalTime])

  const endMarkers = useMemo(() => {
    const lastEndByProcess = new Map<string, number>()
    for (const block of blocks) {
      if (block.processId === null) continue
      const prev = lastEndByProcess.get(block.processId) ?? -1
      if (block.end > prev) lastEndByProcess.set(block.processId, block.end)
    }
    return Array.from(lastEndByProcess.entries())
      .map(([processId, time]) => ({ processId, time }))
      .sort((a, b) => a.time - b.time || compareProcessId(a.processId, b.processId))
  }, [blocks])

  const waitIntervals = useMemo(() => computeWaitIntervals(blocks, arrivals), [blocks, arrivals])
  const processStarts = useMemo(() => computeProcessStarts(blocks, arrivals), [blocks, arrivals])

  const playheadPercent =
    playhead !== null && playhead !== undefined && totalTime > 0
      ? Math.max(0, Math.min(100, (playhead / totalTime) * 100))
      : null

  const prefersReduced =
    typeof window !== 'undefined' &&
    (typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const viewport = viewportRef.current
    const tracks = tracksRef.current
    if (playheadPercent === null || !viewport || !tracks) return
    if (viewport.scrollWidth <= viewport.clientWidth) return

    const viewportBounds = viewport.getBoundingClientRect()
    const tracksBounds = tracks.getBoundingClientRect()
    const playheadPosition =
      viewport.scrollLeft +
      tracksBounds.left -
      viewportBounds.left +
      (tracksBounds.width * playheadPercent) / 100
    const maxScroll = viewport.scrollWidth - viewport.clientWidth
    const nextScroll = Math.max(
      0,
      Math.min(maxScroll, playheadPosition - viewport.clientWidth * 0.7),
    )

    if (Math.abs(viewport.scrollLeft - nextScroll) > 1) {
      viewport.scrollTo({ left: nextScroll, behavior: prefersReduced ? 'auto' : 'smooth' })
    }
  }, [playheadPercent, prefersReduced])

  const playheadSpring = useSpring({
    left: `${playheadPercent ?? 0}%`,
    config: { tension: 280, friction: 28 },
    immediate: prefersReduced,
  })

  function handleTrackClick(event: MouseEvent<HTMLDivElement>) {
    if (!onSeek || totalTime <= 0 || !tracksRef.current) return
    const rect = tracksRef.current.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = (event.clientX - rect.left) / rect.width
    const nearest = Math.round(ratio * totalTime)
    onSeek(Math.max(0, Math.min(totalTime, nearest)))
  }

  if (totalTime <= 0) {
    return (
      <div
        className="border border-line bg-paper-field px-4 py-6 text-center font-mono text-[15px] text-muted"
        data-testid="timeline-chart-empty"
      >
        No timeline data
      </div>
    )
  }

  return (
    <div
      ref={viewportRef}
      className="w-full min-w-0 overflow-x-auto overscroll-x-contain font-mono text-ink select-none"
      role="region"
      aria-label="Timeline chart, scroll horizontally to view all time values"
      tabIndex={0}
      data-testid="timeline-chart"
      data-mode={mode}
    >
      <div
        data-testid="timeline-chart-content"
        className="grid w-full min-w-[36rem] grid-cols-[4rem_minmax(0,1fr)] items-stretch gap-x-3 pr-9 sm:min-w-0"
        style={{ minWidth: `max(100%, ${totalTime * 40 + 96}px)` }}
      >
        {/* Compact mode: colored end markers sitting right above the CPU bar */}
        {mode === 'compact' && endMarkers.length > 0 && (
          <>
            <div aria-hidden="true" />
            <div className="relative mb-1 h-5" data-testid="timeline-end-strip">
              {endMarkers.map((m) => (
                <div
                  key={`end-${m.processId}`}
                  data-testid="timeline-end-marker"
                  data-process={m.processId}
                  data-time={m.time}
                  title={`${m.processId} ends at ${m.time}s`}
                  style={{ left: `${(m.time / totalTime) * 100}%` }}
                  className="pointer-events-none absolute inset-y-0 flex items-end"
                >
                  <span
                    className="h-3.5 w-[2px] shrink-0"
                    style={{ backgroundColor: processColor(m.processId) }}
                  />
                  <span className="pl-1 text-[13px] leading-none font-bold text-ink tabular-nums">
                    {m.time}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Rows + Track area */}
        <div className="contents">
          {/* Left labels column */}
          <div className="flex flex-col gap-1.5">
            {rows.map((row) => {
              const isProcessRow = row.id !== 'cpu' && row.id !== 'idle'
              const isRowHighlighted = isProcessRow && highlightedProcessId === row.id
              return (
                <div
                  key={row.id}
                  onMouseEnter={isProcessRow ? () => onHoverProcess?.(row.id) : undefined}
                  onMouseLeave={isProcessRow ? () => onHoverProcess?.(null) : undefined}
                  className={`flex items-center justify-end pr-1 text-sm font-bold ${
                    row.id === 'idle' ? 'text-muted' : 'text-ink'
                  } ${isRowHighlighted ? 'bg-paper-selected' : ''} ${
                    mode === 'compact' ? 'h-12' : 'h-9'
                  }`}
                >
                  {row.label}
                </div>
              )
            })}
          </div>

          {/* Right tracks + shared playhead overlay */}
          <div
            ref={tracksRef}
            data-testid="timeline-tracks"
            onClick={handleTrackClick}
            onKeyDown={(event) => {
              if (!onSeek) return
              const time = playhead ?? 0
              if (event.key === 'ArrowLeft') {
                event.preventDefault()
                event.stopPropagation()
                onSeek(Math.max(0, time - 1))
              } else if (event.key === 'ArrowRight') {
                event.preventDefault()
                event.stopPropagation()
                onSeek(Math.min(totalTime, time + 1))
              } else if (event.key === 'Home') {
                event.preventDefault()
                event.stopPropagation()
                onSeek(0)
              } else if (event.key === 'End') {
                event.preventDefault()
                event.stopPropagation()
                onSeek(totalTime)
              }
            }}
            role={onSeek ? 'group' : undefined}
            aria-label={onSeek ? 'Timeline tracks; use arrow keys to seek' : undefined}
            tabIndex={onSeek ? 0 : undefined}
            className={`relative flex flex-col gap-1.5 ${onSeek ? 'cursor-pointer' : ''}`}
          >
            {rows.map((row) => {
              const isProcessRow = row.id !== 'cpu' && row.id !== 'idle'
              const rowWaits = mode === 'expanded' && isProcessRow ? waitIntervals.get(row.id) ?? [] : []
              const rowStart = mode === 'expanded' && isProcessRow ? processStarts.get(row.id) : undefined
              const rowEndMarker =
                mode === 'expanded' && isProcessRow
                  ? endMarkers.find((m) => m.processId === row.id)
                  : undefined
              const rowColor = isProcessRow ? processColor(row.id) : undefined
              const isDimmed =
                Boolean(highlightedProcessId) && isProcessRow && highlightedProcessId !== row.id

              return (
                <div
                  key={row.id}
                  data-testid={`timeline-row-${row.id}`}
                  onMouseEnter={isProcessRow ? () => onHoverProcess?.(row.id) : undefined}
                  onMouseLeave={isProcessRow ? () => onHoverProcess?.(null) : undefined}
                  className={`relative w-full border border-line bg-paper-field ${
                    mode === 'compact' ? 'h-12' : 'h-9'
                  }`}
                >
                  <div className="relative h-full w-full overflow-hidden">
                    {/* Waiting intervals (Expanded mode) */}
                    {rowWaits.map((wait, idx) => {
                      const leftPct = (wait.start / totalTime) * 100
                      const widthPct = ((wait.end - wait.start) / totalTime) * 100
                      return (
                        <div
                          key={`wait-${row.id}-${wait.start}-${wait.end}-${idx}`}
                          data-testid="timeline-wait-block"
                          data-process={row.id}
                          data-start={wait.start}
                          data-end={wait.end}
                          title={`${row.id} waiting ${wait.start}–${wait.end}`}
                          aria-label={`${row.id} waiting ${wait.start}–${wait.end}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            borderColor: rowColor,
                            backgroundImage: `repeating-linear-gradient(-45deg, transparent 0 4px, ${rowColor}55 4px 7px)`,
                          }}
                          className={`pointer-events-none absolute inset-y-1.5 border-y border-dashed transition-opacity ${
                            isDimmed ? 'opacity-30' : 'opacity-90'
                          }`}
                        />
                      )
                    })}

                    {/* Running / Idle blocks */}
                    {blocks.filter(row.match).map((block, index) => {
                      const leftPct = (block.start / totalTime) * 100
                      const widthPct = ((block.end - block.start) / totalTime) * 100
                      const isIdle = block.processId === null
                      const bg = processColor(block.processId)
                      const hasHighlight = Boolean(highlightedProcessId)
                      const isMatch = !isIdle && block.processId === highlightedProcessId
                      const highlightClass = hasHighlight
                        ? isMatch
                          ? 'ring-2 ring-inset ring-ink'
                          : 'opacity-35'
                        : ''

                      return (
                        <div
                          key={`${row.id}-${block.processId ?? 'idle'}-${block.start}-${block.end}-${index}`}
                          data-testid="timeline-block"
                          data-process={block.processId ?? 'Idle'}
                          data-start={block.start}
                          data-end={block.end}
                          title={blockLabel(block)}
                          aria-label={blockLabel(block)}
                          onMouseEnter={
                            !isIdle ? () => onHoverProcess?.(block.processId) : undefined
                          }
                          onMouseLeave={!isIdle ? () => onHoverProcess?.(null) : undefined}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: bg,
                          }}
                          className={`absolute inset-y-0 flex items-center justify-center overflow-hidden border-0 px-1 text-[13px] font-bold transition-opacity ${
                            isIdle ? 'text-muted' : 'text-ink'
                          } ${highlightClass}`}
                        >
                          {mode === 'compact' && (
                            <span className="truncate">{block.processId ?? 'Idle'}</span>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Arrival / Start marker (Expanded mode) */}
                  {rowStart !== undefined && rowColor && (
                    <div
                      data-testid="timeline-arrival-marker"
                      data-process={row.id}
                      data-time={rowStart}
                      title={`${row.id} arrives at ${rowStart}s`}
                      style={{ left: `${(rowStart / totalTime) * 100}%` }}
                      className={`pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2 transition-opacity ${
                        isDimmed ? 'opacity-30' : ''
                      }`}
                    >
                      <div
                        className="mx-auto -mt-1 size-2 border border-ink"
                        style={{ backgroundColor: rowColor }}
                      />
                      <div
                        className="mx-auto h-full w-[2px]"
                        style={{ backgroundColor: rowColor }}
                      />
                    </div>
                  )}

                  {/* End marker with completion second (Expanded mode: DDD|14) */}
                  {rowEndMarker && (
                    <div
                      data-testid="timeline-end-marker"
                      data-process={rowEndMarker.processId}
                      data-time={rowEndMarker.time}
                      title={`${rowEndMarker.processId} ends at ${rowEndMarker.time}s`}
                      style={{ left: `${(rowEndMarker.time / totalTime) * 100}%` }}
                      className={`pointer-events-none absolute inset-y-0 z-10 flex items-center transition-opacity ${
                        isDimmed ? 'opacity-30' : ''
                      }`}
                    >
                      <span
                        className="h-full w-[3px] shrink-0"
                        style={{ backgroundColor: processColor(rowEndMarker.processId) }}
                      />
                      <span className="pl-1.5 text-[13px] leading-none font-bold text-ink tabular-nums">
                        {rowEndMarker.time}
                      </span>
                    </div>
                  )}
                </div>
              )
            })}

            {playheadPercent !== null && (
              <animated.div
                data-testid="timeline-playhead"
                data-time={playhead}
                aria-hidden="true"
                style={playheadSpring}
                className="pointer-events-none absolute inset-y-0 z-20 -translate-x-1/2"
              >
                <div className="mx-auto h-full w-[2px] bg-accent" />
                <div className="mx-auto -mt-0.5 size-2 bg-accent" />
              </animated.div>
            )}
          </div>
        </div>

        {/* Time scale ticks */}
        <div aria-hidden="true" />
        <div className="relative mt-2 h-7" data-testid="timeline-scale">
          {ticks.map((tick, index) => {
            const pct = (tick / totalTime) * 100
            const isFirst = index === 0
            const isLast = index === ticks.length - 1
            const alignClass = isFirst
              ? 'translate-x-0'
              : isLast
                ? '-translate-x-full'
                : '-translate-x-1/2'

            return (
              <div
                key={tick}
                style={{ left: `${pct}%` }}
                className={`absolute top-0 flex flex-col items-center ${alignClass}`}
              >
                <div className="h-1.5 w-px bg-line" />
                {onSeek ? (
                  <button
                    type="button"
                    onClick={() => onSeek(tick)}
                    className="mt-0.5 cursor-pointer text-[13px] text-muted tabular-nums hover:text-ink"
                  >
                    {tick}
                  </button>
                ) : (
                  <span className="mt-0.5 text-[13px] text-muted tabular-nums">{tick}</span>
                )}
              </div>
            )
          })}
        </div>

        {mode === 'expanded' && (
          <>
            <div aria-hidden="true" />
            <div className="mt-2 flex flex-wrap items-center gap-4 text-[13px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 bg-ink/70" aria-hidden="true" />
                Run
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-4 border-y border-dashed border-ink/70"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(-45deg, transparent 0 3px, rgba(29,27,24,0.28) 3px 5px)',
                  }}
                  aria-hidden="true"
                />
                Wait
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 border border-ink bg-paper-selected" aria-hidden="true" />
                Start
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

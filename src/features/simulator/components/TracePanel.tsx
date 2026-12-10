import { type Ref, useEffect, useId, useState } from 'react'
import { Pause, Play, RotateCcw, SkipForward, StepBack, StepForward } from 'lucide-react'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'
import { TimelineChart } from '../../../shared/components/TimelineChart'
import { processColor } from '../../../shared/process-colors'
import { PLAYBACK_SPEEDS, type PlaybackSpeed, type UsePlaybackResult } from '../hooks/usePlayback'
import { algorithmPreemptionLabel, algorithms, isPreemptiveAlgorithm } from '../workload'

import { DecisionLog } from './DecisionLog'

export interface TracePanelProps {
  request: SimulationRequest | null
  response: SimulationResponse | null
  playback: UsePlaybackResult
  mode?: 'compact' | 'expanded'
  onModeChange?: (mode: 'compact' | 'expanded') => void
  chartRef?: Ref<HTMLDivElement>
  highlightedProcessId?: string | null
  onHoverProcess?: (processId: string | null) => void
}

const controlBtn =
  'inline-flex h-9 items-center justify-center border border-line bg-paper-field px-3 text-sm font-bold text-ink hover:bg-paper-selected disabled:opacity-40'

export function TracePanel({
  request,
  response,
  playback,
  mode: controlledMode,
  onModeChange,
  chartRef,
  highlightedProcessId = null,
  onHoverProcess,
}: TracePanelProps) {
  const titleId = useId()
  const [internalMode, setInternalMode] = useState<'compact' | 'expanded'>('compact')
  const mode = controlledMode ?? internalMode

  function handleModeChange(next: 'compact' | 'expanded') {
    if (onModeChange) {
      onModeChange(next)
    } else {
      setInternalMode(next)
    }
  }

  const {
    phase,
    currentTime,
    totalTime,
    isPlaying,
    speed,
    snapshot,
    togglePlay,
    stepBack,
    stepForward,
    jumpToEnd,
    seek,
    setSpeed,
  } = playback

  useEffect(() => {
    if (!response) return

    function handleKeyDown(event: KeyboardEvent) {
      const activeElement = document.activeElement
      const activeTag = activeElement?.tagName
      if (
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'SELECT' ||
        activeTag === 'BUTTON' ||
        activeTag === 'A' ||
        activeElement?.getAttribute('contenteditable') === 'true'
      ) {
        return
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (document.activeElement?.closest('[aria-label="Scheduling decision log"] button')) return
        event.preventDefault()
        togglePlay()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        stepBack()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        stepForward()
      } else if (event.key === 'End') {
        event.preventDefault()
        jumpToEnd()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [response, togglePlay, stepBack, stepForward, jumpToEnd])

  const processIds = request
    ? request.processes.map((_, index) => `P${index + 1}`)
    : undefined

  const arrivals = request
    ? Object.fromEntries(request.processes.map((p, index) => [`P${index + 1}`, p.arrivalTime]))
    : undefined

  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 border border-line bg-paper px-5 py-4 font-mono text-ink"
      data-testid="trace-panel"
      data-phase={phase}
    >
      {/* Header bar: Title + meta + Compact/Expanded toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id={titleId} className="text-xl font-bold uppercase">
            Trace
          </h2>
          {request && response && (
            <>
              <span className="text-sm text-muted">
                {algorithms[request.algorithm]} ({request.processes.length})
              </span>
              <span
                data-testid="trace-preemption-badge"
                className={`border px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                  isPreemptiveAlgorithm(request.algorithm)
                    ? 'border-ink bg-paper-selected text-ink'
                    : 'border-line bg-paper-field text-muted'
                }`}
              >
                {algorithmPreemptionLabel(request.algorithm)}
              </span>
            </>
          )}
        </div>

        {response && (
          <div className="flex items-center gap-3">
            <div role="group" aria-label="Timeline view mode" className="flex">
              <button
                type="button"
                aria-pressed={mode === 'compact'}
                onClick={() => handleModeChange('compact')}
                className={`h-9 border border-line px-3.5 text-sm font-bold ${
                  mode === 'compact' ? 'bg-paper-selected text-ink' : 'bg-paper-field text-muted hover:text-ink'
                }`}
              >
                Compact
              </button>
              <button
                type="button"
                aria-pressed={mode === 'expanded'}
                onClick={() => handleModeChange('expanded')}
                className={`-ml-px h-9 border border-line px-3.5 text-sm font-bold ${
                  mode === 'expanded' ? 'bg-paper-selected text-ink' : 'bg-paper-field text-muted hover:text-ink'
                }`}
              >
                Expanded
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      {!response || !request ? (
        <div aria-live="polite" className="pt-4 text-[15px]">
          <p className="font-bold">No run yet</p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div ref={chartRef} className="min-w-0">
            <TimelineChart
              timeline={response.timeline}
              mode={mode}
              playhead={phase === 'running' ? currentTime : null}
              maxTime={totalTime}
              processIds={processIds}
              arrivals={arrivals}
              onSeek={seek}
              highlightedProcessId={highlightedProcessId}
              onHoverProcess={onHoverProcess}
            />
          </div>

          {/* Playback controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className={controlBtn}
                onClick={stepBack}
                disabled={currentTime <= 0}
                aria-label="Step back"
              >
                <StepBack size={14} aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`${controlBtn} min-w-[5.5rem] gap-1.5`}
                onClick={togglePlay}
                disabled={totalTime <= 0}
              >
                {phase === 'completed' ? (
                  <>
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>Replay</span>
                  </>
                ) : isPlaying ? (
                  <>
                    <Pause size={14} aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play size={14} aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className={controlBtn}
                onClick={stepForward}
                disabled={currentTime >= totalTime}
                aria-label="Step forward"
              >
                <StepForward size={14} aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`${controlBtn} gap-1.5`}
                onClick={jumpToEnd}
                disabled={currentTime >= totalTime}
                aria-label="Skip to end"
              >
                <SkipForward size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Skip to end</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted tabular-nums" data-testid="playback-time">
                t = <strong className="text-ink">{currentTime}</strong> / {totalTime}
              </span>

              <div role="group" aria-label="Playback speed" className="flex">
                {PLAYBACK_SPEEDS.map((s: PlaybackSpeed, idx: number) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={speed === s}
                    onClick={() => setSpeed(s)}
                    className={`${idx > 0 ? '-ml-px' : ''} h-9 border border-line px-2.5 text-[13px] font-bold tabular-nums ${
                      speed === s ? 'bg-paper-selected text-ink' : 'bg-paper-field text-muted hover:text-ink'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {phase === 'running' && (
            <aside
              aria-label="Live scheduling status"
              data-testid="live-status-panels"
              className="grid gap-3 border-t border-line pt-4 sm:grid-cols-3"
            >
              {/* On CPU */}
              <div className="border border-line bg-paper-field px-4 py-3">
                <div className="text-[13px] font-bold uppercase text-muted">On CPU</div>
                {snapshot.onCpu ? (
                  <div className="mt-1.5 flex items-center justify-between text-[15px]">
                    <span className="flex items-center gap-2 font-bold">
                      <span
                        className="size-2.5 shrink-0"
                        style={{ backgroundColor: processColor(snapshot.onCpu.processId) }}
                        aria-hidden="true"
                      />
                      {snapshot.onCpu.processId}
                    </span>
                    <span className="text-sm text-muted tabular-nums">
                      {snapshot.onCpu.remaining}u left
                    </span>
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center gap-2 text-[15px] text-muted">
                    <span
                      className="size-2.5 shrink-0"
                      style={{ backgroundColor: processColor(null) }}
                      aria-hidden="true"
                    />
                    Idle
                  </div>
                )}
              </div>

              {/* Ready queue */}
              <div className="border border-line bg-paper-field px-4 py-3">
                <div className="text-[13px] font-bold uppercase text-muted">Ready queue</div>
                {snapshot.readyQueue.length > 0 ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {snapshot.readyQueue.map((entry) => (
                      <li
                        key={entry.processId}
                        className="inline-flex items-center gap-1.5 border border-line bg-paper px-2.5 py-1 text-sm font-medium"
                      >
                        <span
                          className="size-2 shrink-0"
                          style={{ backgroundColor: processColor(entry.processId) }}
                          aria-hidden="true"
                        />
                        <span>{entry.processId}</span>
                        <span className="text-muted tabular-nums">({entry.remaining})</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-muted">Empty</p>
                )}
              </div>

              {/* Next arrival */}
              <div className="border border-line bg-paper-field px-4 py-3">
                <div className="text-[13px] font-bold uppercase text-muted">Next arrival</div>
                {snapshot.nextArrival ? (
                  <div className="mt-1.5 flex items-center justify-between text-[15px]">
                    <span className="font-bold">{snapshot.nextArrival.processIds.join(', ')}</span>
                    <span className="text-sm text-muted tabular-nums">
                      at t = {snapshot.nextArrival.time}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm text-muted">None</p>
                )}
              </div>
            </aside>
          )}
          <DecisionLog request={request} response={response} currentTime={currentTime} seek={seek} />
        </div>
      )}
    </section>
  )
}

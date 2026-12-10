import { animated, useSpring } from '@react-spring/web'
import { type ReactNode, useId } from 'react'
import { Bookmark, GitCompareArrows } from 'lucide-react'
import type { SimulationResponse } from '../../../../shared/contracts/simulation'
import { processColor } from '../../../shared/process-colors'

export interface ResultsPanelProps {
  response: SimulationResponse | null
  onCompare?: () => void
  onSaveRun?: () => void
  exportMenu?: ReactNode
  highlightedProcessId?: string | null
  onHoverProcess?: (processId: string | null) => void
}

const actionBtn =
  'inline-flex h-9 items-center gap-1.5 border border-line bg-paper-field px-3.5 text-sm font-bold text-ink hover:bg-paper-selected disabled:opacity-40'

export function ResultsPanel({
  response,
  onCompare,
  onSaveRun,
  exportMenu,
  highlightedProcessId = null,
  onHoverProcess,
}: ResultsPanelProps) {
  const titleId = useId()
  const prefersReduced =
    typeof window !== 'undefined' &&
    (typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const entrance = useSpring({
    from: { opacity: 0, y: 8 },
    to: { opacity: 1, y: 0 },
    config: { tension: 260, friction: 24 },
    immediate: prefersReduced,
  })

  if (!response) return null

  const { results, averages } = response
  const hasActions = Boolean(onCompare || onSaveRun || exportMenu)

  return (
    <animated.section
      style={entrance}
      aria-labelledby={titleId}
      className="min-w-0 border border-line bg-paper px-5 py-4 font-mono text-ink"
      data-testid="results-panel"
    >
      {/* Header + optional action slots */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <h2 id={titleId} className="text-xl font-bold uppercase">
          Results
        </h2>

        {hasActions && (
          <div className="flex flex-wrap items-center gap-2">
            {onCompare && (
              <button type="button" className={actionBtn} onClick={onCompare}>
                <GitCompareArrows size={15} aria-hidden="true" />
                <span>Compare</span>
              </button>
            )}
            {onSaveRun && (
              <button type="button" className={actionBtn} onClick={onSaveRun}>
                <Bookmark size={15} aria-hidden="true" />
                <span>Save run</span>
              </button>
            )}
            {exportMenu}
          </div>
        )}
      </div>

      {/* Average metric cards */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="border border-line bg-paper-field px-4 py-3">
          <div className="text-[13px] font-bold uppercase text-muted">
            Average turnaround
          </div>
          <div
            className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl"
            data-testid="avg-turnaround"
          >
            {averages.turnaroundTime.toFixed(2)}
          </div>
        </div>

        <div className="border border-line bg-paper-field px-4 py-3">
          <div className="text-[13px] font-bold uppercase text-muted">
            Average waiting
          </div>
          <div
            className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl"
            data-testid="avg-waiting"
          >
            {averages.waitingTime.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Process metrics table */}
      <div
        className="mt-4 max-w-full overflow-x-auto"
        role="region"
        aria-label="Process results table"
        tabIndex={0}
      >
        <table className="w-full min-w-[40rem] border-collapse text-left text-[15px]">
          <thead>
            <tr className="border-b border-line text-[13px] font-bold uppercase text-muted">
              <th className="py-2.5 pr-3">Process</th>
              <th className="px-3 py-2.5 text-right">Arrival</th>
              <th className="px-3 py-2.5 text-right">Burst</th>
              <th className="px-3 py-2.5 text-right">Completion</th>
              <th className="px-3 py-2.5 text-right">Turnaround</th>
              <th className="px-3 py-2.5 text-right">Waiting</th>
              <th className="py-2.5 pl-3 text-right">Response</th>
            </tr>
          </thead>
          <tbody>
            {results.map((row) => {
              const isHighlighted = highlightedProcessId === row.processId
              return (
                <tr
                  key={row.processId}
                  onMouseEnter={() => onHoverProcess?.(row.processId)}
                  onMouseLeave={() => onHoverProcess?.(null)}
                  className={`border-b border-line/60 last:border-b-0 ${
                    isHighlighted ? 'bg-paper-selected' : ''
                  }`}
                >
                  <td className="py-2.5 pr-3 font-bold">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0"
                        style={{ backgroundColor: processColor(row.processId) }}
                        aria-hidden="true"
                      />
                      {row.processId}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.arrivalTime}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.burstTime}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.completionTime}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.turnaroundTime}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{row.waitingTime}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{row.responseTime}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </animated.section>
  )
}

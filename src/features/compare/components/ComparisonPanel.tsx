import { useId } from 'react'
import type { Algorithm, SimulationResponse } from '../../../../shared/contracts/simulation'
import { AlgorithmSelect } from '../../../shared/components/AlgorithmSelect'
import { TimelineChart } from '../../../shared/components/TimelineChart'
import { processColor } from '../../../shared/process-colors'
import { algorithmPreemptionLabel, isPreemptiveAlgorithm } from '../../simulator/workload'

export function isValidQuantum(raw: string): boolean {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return false
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed >= 1
}

export interface ComparisonPanelProps {
  side: 'left' | 'right'
  label: string
  algorithm: Algorithm
  timeQuantum: string
  response: SimulationResponse | null
  peerAverages?: SimulationResponse['averages'] | null
  mode: 'compact' | 'expanded'
  maxTime?: number
  highlightedProcessId?: string | null
  onHoverProcess?: (processId: string | null) => void
  isLoading?: boolean
  error?: string | null
  onAlgorithmChange: (algorithm: Algorithm) => void
  onTimeQuantumChange: (value: string) => void
}

export function ComparisonPanel({
  side,
  label,
  algorithm,
  timeQuantum,
  response,
  peerAverages = null,
  mode,
  maxTime,
  highlightedProcessId = null,
  onHoverProcess,
  isLoading = false,
  error = null,
  onAlgorithmChange,
  onTimeQuantumChange,
}: ComparisonPanelProps) {
  const selectId = useId()
  const quantumId = useId()
  const quantumValid = algorithm !== 'rr' || isValidQuantum(timeQuantum)

  return (
    <section
      aria-label={label}
      data-testid={`comparison-panel-${side}`}
      className="flex min-w-0 flex-col border border-line bg-paper p-5 font-mono text-ink"
    >
      {/* Panel header + algorithm controls */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <label
              id={`${selectId}-label`}
              htmlFor={selectId}
              className="block text-sm font-bold uppercase tracking-wider text-muted"
            >
              {label}
            </label>
            <span
              data-testid={`compare-${side}-preemption-badge`}
              className={`border px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                isPreemptiveAlgorithm(algorithm)
                  ? 'border-ink bg-paper-selected text-ink'
                  : 'border-line bg-paper-field text-muted'
              }`}
            >
              {algorithmPreemptionLabel(algorithm)}
            </span>
          </div>
          <div className="mt-1.5">
            <AlgorithmSelect
              id={selectId}
              labelId={`${selectId}-label`}
              testId={`compare-${side}-algorithm`}
              value={algorithm}
              onChange={onAlgorithmChange}
            />
          </div>
        </div>

        {algorithm === 'rr' && (
          <div className="w-28 shrink-0">
            <label
              htmlFor={quantumId}
              className="block text-sm font-bold uppercase tracking-wider text-muted"
            >
              Quantum
            </label>
            <input
              id={quantumId}
              data-testid={`compare-${side}-quantum`}
              type="text"
              inputMode="numeric"
              value={timeQuantum}
              aria-invalid={!quantumValid}
              onChange={(e) => onTimeQuantumChange(e.target.value)}
              className="manual-input mt-1.5 h-10 w-full px-3 text-[15px] font-bold tabular-nums"
            />
          </div>
        )}
      </div>

      {!quantumValid && (
        <p className="mt-2 text-sm text-accent" role="alert">
          Enter a whole number of 1 or more for time quantum.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 border border-accent bg-paper-selected px-3 py-2 text-sm text-accent"
        >
          {error}
        </div>
      )}

      {/* Timeline chart */}
      <div className="mt-5">
        {isLoading && (
          <div className="mb-2 text-right text-[13px] font-bold uppercase text-muted">
            Updating…
          </div>
        )}

        {response ? (
          <TimelineChart
            timeline={response.timeline}
            mode={mode}
            maxTime={maxTime}
            processIds={response.results.map((r) => r.processId)}
            arrivals={Object.fromEntries(response.results.map((r) => [r.processId, r.arrivalTime]))}
            highlightedProcessId={highlightedProcessId}
            onHoverProcess={onHoverProcess}
          />
        ) : (
          <div className="border border-line bg-paper-field px-4 py-6 text-center text-[15px] text-muted">
            {isLoading ? 'Running…' : 'No result'}
          </div>
        )}
      </div>

      {/* Average metric cards */}
      {response && (() => {
        const turnaroundDelta =
          peerAverages &&
          Number((response.averages.turnaroundTime - peerAverages.turnaroundTime).toFixed(2)) < 0
            ? (response.averages.turnaroundTime - peerAverages.turnaroundTime).toFixed(2)
            : null
        const waitingDelta =
          peerAverages &&
          Number((response.averages.waitingTime - peerAverages.waitingTime).toFixed(2)) < 0
            ? (response.averages.waitingTime - peerAverages.waitingTime).toFixed(2)
            : null

        return (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div
                data-testid={`compare-${side}-turnaround-card`}
                className={`border bg-paper-field px-4 py-3 ${
                  turnaroundDelta ? 'border-ink' : 'border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold uppercase text-muted">
                    Avg Turnaround
                  </span>
                  {turnaroundDelta && (
                    <span
                      data-testid={`compare-${side}-turnaround-delta`}
                      className="border border-ink bg-paper-selected px-1.5 py-0.5 text-[13px] font-bold tabular-nums text-ink"
                    >
                      {turnaroundDelta}
                    </span>
                  )}
                </div>
                <div
                  data-testid={`compare-${side}-avg-turnaround`}
                  className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl"
                >
                  {response.averages.turnaroundTime.toFixed(2)}
                </div>
              </div>

              <div
                data-testid={`compare-${side}-waiting-card`}
                className={`border bg-paper-field px-4 py-3 ${
                  waitingDelta ? 'border-ink' : 'border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold uppercase text-muted">
                    Avg Waiting
                  </span>
                  {waitingDelta && (
                    <span
                      data-testid={`compare-${side}-waiting-delta`}
                      className="border border-ink bg-paper-selected px-1.5 py-0.5 text-[13px] font-bold tabular-nums text-ink"
                    >
                      {waitingDelta}
                    </span>
                  )}
                </div>
                <div
                  data-testid={`compare-${side}-avg-waiting`}
                  className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl"
                >
                  {response.averages.waitingTime.toFixed(2)}
                </div>
              </div>
            </div>

            {/* Compact process results table */}
            <div
              className="mt-5 max-w-full overflow-x-auto border-t border-line pt-4"
              role="region"
              aria-label={`${label} process results table`}
              tabIndex={0}
            >
              <table className="w-full min-w-[36rem] border-collapse text-left text-[15px]">
                <thead>
                  <tr className="border-b border-line text-[13px] font-bold uppercase text-muted">
                    <th className="py-2 pr-2">Proc</th>
                    <th className="px-2 py-2 text-right">Arr</th>
                    <th className="px-2 py-2 text-right">Burst</th>
                    <th className="px-2 py-2 text-right">Comp</th>
                    <th className="px-2 py-2 text-right">TAT</th>
                    <th className="px-2 py-2 text-right">Wait</th>
                    <th className="py-2 pl-2 text-right">Resp</th>
                  </tr>
                </thead>
                <tbody>
                  {response.results.map((row) => {
                    const isHighlighted = highlightedProcessId === row.processId
                    return (
                      <tr
                        key={row.processId}
                        data-testid={`compare-${side}-row-${row.processId}`}
                        onMouseEnter={() => onHoverProcess?.(row.processId)}
                        onMouseLeave={() => onHoverProcess?.(null)}
                        className={`border-b border-line/60 last:border-b-0 transition-colors ${
                          isHighlighted ? 'bg-paper-selected' : ''
                        }`}
                      >
                        <td className="py-2 pr-2 font-bold">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="size-2.5 shrink-0"
                              style={{ backgroundColor: processColor(row.processId) }}
                              aria-hidden="true"
                            />
                            {row.processId}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">{row.arrivalTime}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{row.burstTime}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{row.completionTime}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{row.turnaroundTime}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{row.waitingTime}</td>
                        <td className="py-2 pl-2 text-right tabular-nums">{row.responseTime}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )
      })()}
    </section>
  )
}

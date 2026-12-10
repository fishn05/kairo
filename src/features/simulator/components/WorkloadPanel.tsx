import { useId } from 'react'
import { Link2 } from 'lucide-react'
import type { Algorithm } from '../../../../shared/contracts/simulation'
import { AlgorithmSelect } from '../../../shared/components/AlgorithmSelect'
import { processColor } from '../../../shared/process-colors'
import type { FieldErrors, ProcessField, WorkloadDraft } from '../types'
import {
  algorithmPreemptionLabel,
  isPreemptiveAlgorithm,
  PROCESS_LIMITS,
  processFields,
  processPath,
} from '../workload'

interface WorkloadPanelProps {
  draft: WorkloadDraft
  errors: FieldErrors
  isRunning: boolean
  requestError: string | null
  onProcessChange: (index: number, field: ProcessField, value: string) => void
  onCountChange: (change: number) => void
  onAlgorithmChange: (algorithm: Algorithm) => void
  onQuantumChange: (value: string) => void
  onRun: () => void
  onReset: () => void
  onCopyLink: () => void
  copyStatus?: string | null
  copyError?: string | null
  highlightedProcessId?: string | null
  onHoverProcess?: (processId: string | null) => void
}

const secondary = 'border border-line bg-paper-field px-3 font-bold hover:bg-paper-selected disabled:opacity-40'
const field = 'w-full min-w-0 border border-line bg-paper-field px-2 aria-invalid:border-accent aria-invalid:bg-paper-selected disabled:opacity-60'

export function WorkloadPanel({
  draft, errors, isRunning, requestError, onProcessChange, onCountChange,
  onAlgorithmChange, onQuantumChange, onRun, onReset, onCopyLink,
  copyStatus = null, copyError = null,
  highlightedProcessId = null, onHoverProcess,
}: WorkloadPanelProps) {
  const id = useId()
  const count = draft.processes.length

  return (
    <section aria-labelledby={`${id}-title`} className="border border-line bg-paper px-4 pt-4 pb-5 text-[15px] sm:px-[21px]">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-xl leading-6 font-bold uppercase">Workload</h2>
        <button type="button" onClick={onCopyLink} className={`${secondary} h-9 gap-2 inline-flex items-center`}>
          <Link2 size={15} aria-hidden="true" />
          <span>Copy link</span>
        </button>
      </div>
      {copyError && (
        <div role="alert" className="mt-2 border border-accent bg-paper-selected px-3 py-2 text-sm font-bold text-accent">
          Copy link failed: {copyError}
        </div>
      )}
      {copyStatus && !copyError && (
        <div aria-live="polite" className="mt-2 border border-line bg-paper-field px-3 py-2 text-sm">
          {copyStatus}
        </div>
      )}

      <form noValidate onSubmit={(event) => { event.preventDefault(); onRun() }}>
        <div className="mt-3 flex items-center justify-between gap-2 border-y border-line py-3.5">
          <p className="font-bold">Processes</p>
          <div className="grid shrink-0 grid-cols-[2.625rem_2.75rem_2.625rem] gap-[7px] text-center">
            <button type="button" aria-label="Remove one process" className={`${secondary} h-[42px] px-0 text-lg`} disabled={count <= PROCESS_LIMITS.min || isRunning} onClick={() => onCountChange(-1)}>−</button>
            <output aria-label="Process count" className="grid h-[42px] place-items-center border border-line bg-paper-selected text-lg font-bold">{count}</output>
            <button type="button" aria-label="Add one process" className={`${secondary} h-[42px] px-0 text-lg`} disabled={count >= PROCESS_LIMITS.max || isRunning} onClick={() => onCountChange(1)}>+</button>
          </div>
        </div>
        {errors.processes && <p role="alert" className="mt-2 text-sm text-accent">{errors.processes}</p>}

        <div className="mt-3 grid grid-cols-[minmax(3rem,4.5rem)_repeat(3,minmax(0,1fr))] gap-x-2 gap-y-2.5 sm:gap-x-3">
          <div className="pb-1 text-[13px] text-muted">Process</div>
          {processFields.map(({ name, label }) => (
            <div key={name} className="pb-1 text-[13px] text-muted">{label}</div>
          ))}
          {draft.processes.map((process, index) => {
            const pid = `P${index + 1}`
            const isHighlighted = highlightedProcessId === pid
            return (
              <div key={index} className="contents">
                <span
                  onMouseEnter={() => onHoverProcess?.(pid)}
                  onMouseLeave={() => onHoverProcess?.(null)}
                  className={`flex h-10 items-center gap-2.5 font-medium ${isHighlighted ? 'bg-paper-selected' : ''}`}
                >
                  <span className="size-2 shrink-0" style={{ backgroundColor: processColor(pid) }} aria-hidden="true" />
                  {pid}
                </span>
                {processFields.map(({ name, label }) => {
                  const path = processPath(index, name)
                  const message = errors[path]
                  const messageId = `${id}-${index}-${name}-error`

                  return (
                    <div
                      key={name}
                      onMouseEnter={() => onHoverProcess?.(pid)}
                      onMouseLeave={() => onHoverProcess?.(null)}
                      className={`min-w-0 ${isHighlighted ? 'bg-paper-selected' : ''}`}
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`${pid} ${label}`}
                        aria-invalid={Boolean(message)}
                        aria-describedby={message ? messageId : undefined}
                        value={process[name]}
                        disabled={isRunning}
                        className={`${field} h-10 sm:px-3`}
                        onChange={(event) => onProcessChange(index, name, event.target.value)}
                      />
                      {message && <p id={messageId} role="alert" className="mt-1 text-[13px] leading-tight text-accent">{message}</p>}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        <div className="mt-5 border-t border-line pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <label id={`${id}-algorithm-label`} htmlFor={`${id}-algorithm`} className="block text-sm font-bold text-muted">Algorithm</label>
            <span
              data-testid="workload-preemption-badge"
              className={`border px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                isPreemptiveAlgorithm(draft.algorithm)
                  ? 'border-ink bg-paper-selected text-ink'
                  : 'border-line bg-paper-field text-muted'
              }`}
            >
              {algorithmPreemptionLabel(draft.algorithm)}
            </span>
          </div>
          <div className="mt-2">
            <AlgorithmSelect
              id={`${id}-algorithm`}
              labelId={`${id}-algorithm-label`}
              value={draft.algorithm}
              disabled={isRunning}
              invalid={Boolean(errors.algorithm)}
              onChange={onAlgorithmChange}
            />
          </div>
          {errors.algorithm && <p role="alert" className="mt-1 text-sm text-accent">{errors.algorithm}</p>}

          {draft.algorithm === 'rr' && (
            <div className="mt-3">
              <label htmlFor={`${id}-quantum`} className="block text-sm font-bold text-muted">Time quantum</label>
              <input
                id={`${id}-quantum`}
                type="text"
                inputMode="numeric"
                value={draft.timeQuantum}
                disabled={isRunning}
                aria-invalid={Boolean(errors.timeQuantum)}
                aria-describedby={errors.timeQuantum ? `${id}-quantum-error` : undefined}
                className={`${field} mt-1.5 h-10`}
                onChange={(event) => onQuantumChange(event.target.value)}
              />
              {errors.timeQuantum && <p id={`${id}-quantum-error`} role="alert" className="mt-1 text-sm text-accent">{errors.timeQuantum}</p>}
            </div>
          )}

          {requestError && <p role="alert" className="mt-3 text-sm text-accent">{requestError}</p>}
          <div className="mt-4 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 text-[15px]">
            <button type="button" className={`${secondary} h-10`} onClick={onReset}>Reset</button>
            <button type="submit" disabled={isRunning} className="h-10 border border-ink bg-ink px-2 font-bold text-paper-field hover:opacity-85 disabled:opacity-60">
              {isRunning ? 'Running…' : requestError ? 'Retry' : 'Run simulation'}
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}

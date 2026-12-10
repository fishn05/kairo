import { useCallback, useEffect, useId, useState } from 'react'
import { ArrowUpRight, Lock } from 'lucide-react'
import type { SavedRunSnapshot, SavedRunSummary } from '../../../shared/contracts/saved-run'
import { processColor } from '../../shared/process-colors'
import { useAuth } from '../account/api'
import { ALGORITHM_LABELS, defaultSavedRunsClient, type SavedRunsClient } from './api'
import { SavedRunList } from './components/SavedRunList'

export interface HistoryPageProps {
  client?: SavedRunsClient
  onSignIn?: () => void
  onOpenSnapshot?: (snapshot: SavedRunSnapshot) => void
}

function formatSavedDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function HistoryPage({
  client = defaultSavedRunsClient,
  onSignIn,
  onOpenSnapshot,
}: HistoryPageProps) {
  const id = useId()
  const { status, setPendingAction } = useAuth()
  const [runs, setRuns] = useState<SavedRunSummary[]>([])
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [selectedSnapshot, setSelectedSnapshot] = useState<SavedRunSnapshot | null>(null)
  const [isLoadingList, setIsLoadingList] = useState(false)
  const [isLoadingSnapshot, setIsLoadingSnapshot] = useState(false)
  const [deletingRunId, setDeletingRunId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadSnapshot = useCallback(
    async (runId: string) => {
      setSelectedRunId(runId)
      setIsLoadingSnapshot(true)
      setError(null)
      try {
        const snapshot = await client.get(runId)
        setSelectedSnapshot(snapshot)
      } catch (err) {
        setSelectedSnapshot(null)
        setError(err instanceof Error ? err.message : 'Unable to load saved run.')
      } finally {
        setIsLoadingSnapshot(false)
      }
    },
    [client],
  )

  const loadRuns = useCallback(async () => {
    setIsLoadingList(true)
    setError(null)
    try {
      const items = await client.list()
      setRuns(items)
      if (items.length > 0) {
        const nextId = items.some((item) => item.runId === selectedRunId) ? selectedRunId! : items[0].runId
        await loadSnapshot(nextId)
      } else {
        setSelectedRunId(null)
        setSelectedSnapshot(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved runs.')
    } finally {
      setIsLoadingList(false)
    }
  }, [client, loadSnapshot, selectedRunId])

  useEffect(() => {
    if (status === 'signed-in') {
      void loadRuns()
    } else {
      setRuns([])
      setSelectedRunId(null)
      setSelectedSnapshot(null)
    }
  }, [status])

  async function handleDelete(runId: string) {
    setDeletingRunId(runId)
    setError(null)
    try {
      await client.delete(runId)
      const remaining = runs.filter((run) => run.runId !== runId)
      setRuns(remaining)
      if (selectedRunId === runId) {
        if (remaining.length > 0) {
          await loadSnapshot(remaining[0].runId)
        } else {
          setSelectedRunId(null)
          setSelectedSnapshot(null)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete saved run.')
    } finally {
      setDeletingRunId(null)
    }
  }

  if (status !== 'signed-in') {
    return (
      <section aria-labelledby={`${id}-guest-title`} className="mx-auto w-full max-w-[520px] border border-line bg-paper p-6 text-[15px] sm:p-8">
        <div className="flex items-start gap-3 border-b border-line pb-4">
          <div className="grid size-10 shrink-0 place-items-center border border-line bg-paper-field text-ink">
            <Lock size={18} aria-hidden="true" />
          </div>
          <div>
            <h1 id={`${id}-guest-title`} className="text-3xl font-bold uppercase text-ink sm:text-4xl">
              History
            </h1>
            <p className="mt-2 text-[15px] text-muted">
              Sign in to view your saved runs.
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={status === 'pending'}
            className="h-11 border border-ink bg-ink px-5 text-[15px] font-bold text-paper-field hover:opacity-85 disabled:opacity-60"
            onClick={() => {
              setPendingAction({
                type: 'open-history',
                label: 'Sign in to view your saved run history.',
              })
              onSignIn?.()
            }}
          >
            Sign in
          </button>
        </div>
      </section>
    )
  }

  const totalDuration = selectedSnapshot
    ? selectedSnapshot.response.timeline.reduce((max, block) => Math.max(max, block.end), 0)
    : 0

  return (
    <section aria-labelledby={`${id}-title`} className="min-w-0 space-y-4 text-[15px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper px-5 py-4">
        <h1 id={`${id}-title`} className="text-3xl font-bold uppercase text-ink sm:text-4xl">
          History
        </h1>
        <button
          type="button"
          disabled={isLoadingList}
          className="h-10 border border-line bg-paper-field px-4 text-sm font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
          onClick={() => void loadRuns()}
        >
          {isLoadingList ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <p role="alert" className="border border-accent bg-paper-selected px-4 py-3 text-[15px] text-accent">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <div>
          {isLoadingList && runs.length === 0 ? (
            <div className="border border-line bg-paper p-5 text-[15px] text-muted">Loading saved runs…</div>
          ) : (
            <SavedRunList
              runs={runs}
              selectedRunId={selectedRunId}
              deletingRunId={deletingRunId}
              onSelect={(runId) => void loadSnapshot(runId)}
              onDelete={handleDelete}
            />
          )}
        </div>

        <div className="min-w-0 border border-line bg-paper p-5 sm:p-6">
          {isLoadingSnapshot ? (
            <p className="text-[15px] text-muted">Loading snapshot…</p>
          ) : !selectedSnapshot ? (
            <p className="text-[15px] text-muted">Select a saved run to inspect.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold uppercase text-ink">
                      {ALGORITHM_LABELS[selectedSnapshot.request.algorithm]}
                    </h2>
                    {selectedSnapshot.request.algorithm === 'rr' && (
                      <span className="border border-line bg-paper-field px-2.5 py-0.5 text-[13px] font-bold text-ink">
                        Quantum {selectedSnapshot.request.timeQuantum}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {formatSavedDate(selectedSnapshot.createdAt)}
                  </p>
                </div>

                {onOpenSnapshot && (
                  <button
                    type="button"
                    className="inline-flex h-10 items-center gap-1.5 border border-ink bg-ink px-4 text-sm font-bold text-paper-field hover:opacity-85"
                    onClick={() => onOpenSnapshot(selectedSnapshot)}
                  >
                    Open in simulator
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div>
                <h3 className="text-[13px] font-bold uppercase tracking-wide text-muted">
                  Timeline
                </h3>
                <div className="mt-2 border border-line bg-paper-field p-3">
                  <div className="flex h-11 w-full overflow-hidden border border-line bg-paper">
                    {selectedSnapshot.response.timeline.map((block, index) => {
                      const duration = block.end - block.start
                      const widthPct = totalDuration > 0 ? (duration / totalDuration) * 100 : 0
                      const isIdle = block.processId === null

                      return (
                        <div
                          key={`${block.processId ?? 'idle'}-${block.start}-${index}`}
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: isIdle ? undefined : processColor(block.processId!),
                          }}
                          title={`${block.processId ?? 'Idle'}: ${block.start}-${block.end}`}
                          className={`flex items-center justify-center overflow-hidden border-r border-line last:border-r-0 text-[13px] font-bold ${
                            isIdle ? 'bg-paper-selected text-muted' : 'text-paper-field'
                          }`}
                        >
                          <span className="truncate px-1">
                            {block.processId ?? 'Idle'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-1.5 flex justify-between text-[13px] text-muted">
                    <span>0</span>
                    <span>{totalDuration}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="border border-line bg-paper-field p-4">
                  <p className="text-[13px] uppercase text-muted">Avg turnaround</p>
                  <p className="mt-1 text-3xl font-bold text-ink sm:text-4xl">
                    {selectedSnapshot.response.averages.turnaroundTime.toFixed(2)}
                  </p>
                </div>
                <div className="border border-line bg-paper-field p-4">
                  <p className="text-[13px] uppercase text-muted">Avg waiting</p>
                  <p className="mt-1 text-3xl font-bold text-ink sm:text-4xl">
                    {selectedSnapshot.response.averages.waitingTime.toFixed(2)}
                  </p>
                </div>
              </div>

              <div
                className="max-w-full overflow-x-auto"
                role="region"
                aria-label="Saved run process results table"
                tabIndex={0}
              >
                <table className="w-full min-w-[48rem] border-collapse border border-line text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line bg-paper-field text-[13px] text-muted">
                      <th className="px-3 py-2.5 font-bold">Process</th>
                      <th className="px-3 py-2.5 font-bold">Arrival</th>
                      <th className="px-3 py-2.5 font-bold">Burst</th>
                      <th className="px-3 py-2.5 font-bold">Completion</th>
                      <th className="px-3 py-2.5 font-bold">Turnaround</th>
                      <th className="px-3 py-2.5 font-bold">Waiting</th>
                      <th className="px-3 py-2.5 font-bold">Response</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selectedSnapshot.response.results.map((row) => (
                      <tr key={row.processId}>
                        <td className="px-3 py-2.5 font-bold text-ink">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="size-2 shrink-0"
                              style={{ backgroundColor: processColor(row.processId) }}
                              aria-hidden="true"
                            />
                            {row.processId}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">{row.arrivalTime}</td>
                        <td className="px-3 py-2.5">{row.burstTime}</td>
                        <td className="px-3 py-2.5">{row.completionTime}</td>
                        <td className="px-3 py-2.5">{row.turnaroundTime}</td>
                        <td className="px-3 py-2.5">{row.waitingTime}</td>
                        <td className="px-3 py-2.5">{row.responseTime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

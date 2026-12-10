import { useCallback, useEffect, useRef, useState } from 'react'
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom'
import type { SavedRunSnapshot } from '../../../shared/contracts/saved-run'
import type { SimulationRequest, SimulationResponse } from '../../../shared/contracts/simulation'
import { runLocalSimulation } from '../../shared/api/simulations'
import { useAuth } from '../account/api'
import { defaultSavedRunsClient, type SavedRunsClient } from '../history/api'
import { ExportControls } from './components/ExportControls'
import { ResultsPanel } from './components/ResultsPanel'
import { TracePanel } from './components/TracePanel'
import { WorkloadPanel } from './components/WorkloadPanel'
import { usePlayback } from './hooks/usePlayback'
import { type RunSimulation, useSimulation } from './hooks/useSimulation'
import type { WorkloadDraft } from './types'
import { createProcess, decodeWorkload, defaultWorkload, encodeWorkload, processFields, PROCESS_LIMITS, processPath } from './workload'

export interface SimulatorPageProps {
  runSimulation?: RunSimulation<SimulationResponse>
  savedRunsClient?: SavedRunsClient
}

interface SimulatorLocationState {
  savedRun?: SavedRunSnapshot
  savedRunOwner?: string
  pendingSave?: { run: SubmittedRun; key: string }
}

interface SubmittedRun {
  request: SimulationRequest
  response: SimulationResponse
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `save-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function requestToDraft(request: SimulationRequest): WorkloadDraft {
  return {
    algorithm: request.algorithm,
    processes: request.processes.map((process) => ({
      arrivalTime: String(process.arrivalTime),
      burstTime: String(process.burstTime),
      priority: String(process.priority),
    })),
    timeQuantum: request.algorithm === 'rr' ? String(request.timeQuantum) : '2',
  }
}

type SimulatorDependencies = Required<SimulatorPageProps>

export function SimulatorPage({
  runSimulation = runLocalSimulation,
  savedRunsClient = defaultSavedRunsClient,
}: SimulatorPageProps) {
  const inRouter = useInRouterContext()

  if (inRouter) {
    return <RouterSimulatorPage runSimulation={runSimulation} savedRunsClient={savedRunsClient} />
  }

  return <SimulatorPageContent runSimulation={runSimulation} savedRunsClient={savedRunsClient} />
}

function RouterSimulatorPage(props: SimulatorDependencies) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const state = (location.state as SimulatorLocationState | null) ?? null
  const ownsSnapshot = !state?.savedRunOwner || state.savedRunOwner === user?.id

  return (
    <SimulatorPageContent
      {...props}
      key={state?.savedRunOwner && user?.id}
      locationState={ownsSnapshot ? state : null}
      initialSearch={location.search}
      onNavigate={(to, options) => navigate(to, options)}
    />
  )
}

function SimulatorPageContent({
  runSimulation,
  savedRunsClient,
  locationState = null,
  initialSearch = '',
  onNavigate,
}: SimulatorDependencies & {
  locationState?: SimulatorLocationState | null
  initialSearch?: string
  onNavigate?: (to: string, options?: { state?: unknown; replace?: boolean }) => void
}) {
  const [draft, setDraft] = useState(() => {
    if (locationState?.savedRun) return requestToDraft(locationState.savedRun.request)
    return decodeWorkload(new URLSearchParams(initialSearch)) ?? defaultWorkload()
  })
  const [loadedSnapshot, setLoadedSnapshot] = useState<SubmittedRun | null>(null)
  const [chartMode, setChartMode] = useState<'compact' | 'expanded'>('compact')
  const [highlightedProcessId, setHighlightedProcessId] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)

  const { status: authStatus, setPendingAction } = useAuth()
  const chartRef = useRef<HTMLDivElement>(null)
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey())
  const savingKeyRef = useRef<string | null>(null)
  const handledRestoredRunRef = useRef<SubmittedRun | null>(null)

  const executeSimulation = useCallback<RunSimulation<SubmittedRun>>(
    async (request, signal) => {
      const response = await runSimulation(request, signal)
      return { request, response }
    },
    [runSimulation],
  )

  const { isRunning, result, errors, requestError, run, reset, clearFieldError } =
    useSimulation(executeSimulation)

  const activeRun = result ?? loadedSnapshot
  const playback = usePlayback(activeRun?.request ?? null, activeRun?.response ?? null)
  const { jumpToEnd } = playback

  // Reset save state and generate a fresh idempotency key whenever a new simulation result arrives.
  useEffect(() => {
    if (!result) return
    idempotencyKeyRef.current = createIdempotencyKey()
    setSaveStatus(null)
    setSaveError(null)
  }, [result])

  const saveRun = useCallback(async (submitted: SubmittedRun, key: string) => {
    if (savingKeyRef.current === key) return
    savingKeyRef.current = key
    setSaveError(null)
    try {
      await savedRunsClient.save(submitted.request, key)
      if (idempotencyKeyRef.current === key) setSaveStatus('Run saved to history.')
    } catch (err) {
      if (idempotencyKeyRef.current === key) {
        setSaveError(err instanceof Error ? err.message : 'Unable to save run.')
      }
    } finally {
      if (savingKeyRef.current === key) savingKeyRef.current = null
    }
  }, [savedRunsClient])

  useEffect(() => {
    const pendingSave = locationState?.pendingSave
    const restored = pendingSave?.run ?? locationState?.savedRun
    if (!restored || restored === handledRestoredRunRef.current) return
    if (pendingSave && authStatus !== 'signed-in') return

    handledRestoredRunRef.current = restored
    reset()
    setDraft(requestToDraft(restored.request))
    setLoadedSnapshot(restored)
    setSaveError(null)
    setSaveStatus(null)
    idempotencyKeyRef.current = pendingSave?.key ?? createIdempotencyKey()
    if (pendingSave) {
      onNavigate?.('/', { state: null, replace: true })
      void saveRun(restored, pendingSave.key)
    }
  }, [authStatus, locationState, onNavigate, reset, saveRun])

  // Jump directly to the completed state when a saved snapshot is loaded.
  useEffect(() => {
    if (loadedSnapshot) {
      jumpToEnd()
    }
  }, [loadedSnapshot, jumpToEnd])

  function changeCount(change: number) {
    if (change < 0) {
      for (const { name } of processFields) {
        clearFieldError(processPath(draft.processes.length - 1, name))
      }
    }
    clearFieldError('processes')
    setDraft((current) => {
      const count = current.processes.length + change
      if (count < PROCESS_LIMITS.min || count > PROCESS_LIMITS.max) return current
      const processes = change < 0 ? current.processes.slice(0, count) : [...current.processes, createProcess()]
      return { ...current, processes }
    })
  }

  function handleRun() {
    setLoadedSnapshot(null)
    setSaveStatus(null)
    setSaveError(null)
    void run(draft)
  }

  function handleReset() {
    reset()
    idempotencyKeyRef.current = createIdempotencyKey()
    setLoadedSnapshot(null)
    setSaveStatus(null)
    setSaveError(null)
    setDraft(defaultWorkload())
  }

  async function handleCopyLink() {
    setCopyStatus(null)
    setCopyError(null)
    try {
      const url = new URL(window.location.href)
      url.search = encodeWorkload(draft).toString()
      url.hash = ''
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard access is unavailable')
      }
      await navigator.clipboard.writeText(url.href)
      setCopyStatus('Link copied to clipboard.')
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Unable to copy link.')
    }
  }

  function handleCompare() {
    if (!activeRun || !onNavigate) return
    onNavigate('/compare', { state: { request: activeRun.request } })
  }

  function handleSaveRun() {
    if (!activeRun) return

    if (authStatus !== 'signed-in') {
      const pendingSave = { run: activeRun, key: idempotencyKeyRef.current }
      setPendingAction({
        type: 'save-run',
        label: 'Sign in to save your completed run.',
        onResume: () => onNavigate?.('/', { state: { pendingSave }, replace: true }),
      })
      onNavigate?.('/sign-in')
      return
    }

    void saveRun(activeRun, idempotencyKeyRef.current)
  }

  const showWorkload = playback.phase !== 'running'

  const panel = (
    <WorkloadPanel
      draft={draft}
      errors={errors}
      isRunning={isRunning}
      requestError={requestError}
      onProcessChange={(index, field, value) => {
        clearFieldError(processPath(index, field))
        setDraft((current) => ({
          ...current,
          processes: current.processes.map((process, row) => row === index ? { ...process, [field]: value } : process),
        }))
      }}
      onCountChange={changeCount}
      onAlgorithmChange={(algorithm) => {
        clearFieldError('algorithm')
        clearFieldError('timeQuantum')
        setDraft((current) => ({ ...current, algorithm }))
      }}
      onQuantumChange={(timeQuantum) => {
        clearFieldError('timeQuantum')
        setDraft((current) => ({ ...current, timeQuantum }))
      }}
      onRun={handleRun}
      onReset={handleReset}
      onCopyLink={() => { void handleCopyLink() }}
      copyStatus={copyStatus}
      copyError={copyError}
      highlightedProcessId={highlightedProcessId}
      onHoverProcess={setHighlightedProcessId}
    />
  )

  const isCompleted = playback.phase === 'completed' && activeRun !== null

  const exportCard = isCompleted && activeRun ? (
    <div className="border border-line bg-paper px-5 py-4">
      <ExportControls
        request={activeRun.request}
        response={activeRun.response}
        getChartElement={() => chartRef.current}
      />
    </div>
  ) : null

  return (
    <main className="font-mono text-ink">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-3">
        <h1 className="text-3xl leading-none font-bold tracking-tight uppercase sm:text-4xl">
          Simulator
        </h1>
      </div>

      <div
        className={`mt-4 grid items-start gap-[22px] ${
          showWorkload ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''
        }`}
      >
        <div className="min-w-0 space-y-4">
          <TracePanel
            request={activeRun?.request ?? null}
            response={activeRun?.response ?? null}
            playback={playback}
            mode={chartMode}
            onModeChange={setChartMode}
            chartRef={chartRef}
            highlightedProcessId={highlightedProcessId}
            onHoverProcess={setHighlightedProcessId}
          />

          {isCompleted && activeRun && (
            <>
              <ResultsPanel
                response={activeRun.response}
                onCompare={handleCompare}
                onSaveRun={handleSaveRun}
                highlightedProcessId={highlightedProcessId}
                onHoverProcess={setHighlightedProcessId}
              />

              {saveError && (
                <div
                  role="alert"
                  className="border border-accent bg-paper-selected px-4 py-2.5 text-sm font-bold text-accent"
                >
                  {saveError}
                </div>
              )}

              {saveStatus && !saveError && (
                <div
                  aria-live="polite"
                  className="border border-line bg-paper-field px-4 py-2.5 text-sm text-ink"
                >
                  {saveStatus}
                </div>
              )}
            </>
          )}
        </div>

        {showWorkload && (
          <div className="space-y-4">
            {panel}
            {exportCard}
          </div>
        )}
      </div>
    </main>
  )
}

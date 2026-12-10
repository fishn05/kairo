import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useInRouterContext, useLocation } from 'react-router-dom'
import type {
  Algorithm,
  ProcessInput,
  SimulationRequest,
  SimulationResponse,
} from '../../../shared/contracts/simulation'
import { runLocalSimulation, type SimulationClient } from '../../shared/api/simulations'
import { SRTF_FIXTURE } from '../../shared/fixtures/simulation-fixtures'
import { ComparisonPanel, isValidQuantum } from './components/ComparisonPanel'

export interface ComparePageProps {
  initialRequest?: SimulationRequest
  runSimulation?: SimulationClient
}

interface SideState {
  algorithm: Algorithm
  timeQuantum: string
  response: SimulationResponse | null
  isLoading: boolean
  error: string | null
}

function buildSimulationRequest(
  processes: ProcessInput[],
  algorithm: Algorithm,
  timeQuantum: number,
): SimulationRequest {
  if (algorithm === 'rr') {
    return { algorithm: 'rr', processes, timeQuantum }
  }
  return { algorithm, processes }
}

function maxEndTime(response: SimulationResponse | null): number {
  if (!response) return 0
  return response.timeline.reduce((max, block) => Math.max(max, block.end), 0)
}

function defaultRightAlgorithm(leftAlgorithm: Algorithm): Algorithm {
  return leftAlgorithm === 'fcfs' ? 'srtf' : 'fcfs'
}

function RouterCompareWrapper(props: ComparePageProps) {
  const location = useLocation()
  const state = location.state as { request?: SimulationRequest } | null
  const resolvedRequest = props.initialRequest ?? state?.request ?? SRTF_FIXTURE.request
  return (
    <ComparePageContent
      startingRequest={resolvedRequest}
      runSimulation={props.runSimulation ?? runLocalSimulation}
      useRouterLinks
    />
  )
}

export function ComparePage(props: ComparePageProps) {
  const inRouter = useInRouterContext()

  if (inRouter) {
    return <RouterCompareWrapper {...props} />
  }

  return (
    <ComparePageContent
      startingRequest={props.initialRequest ?? SRTF_FIXTURE.request}
      runSimulation={props.runSimulation ?? runLocalSimulation}
      useRouterLinks={false}
    />
  )
}

function ComparePageContent({
  startingRequest,
  runSimulation,
  useRouterLinks,
}: {
  startingRequest: SimulationRequest
  runSimulation: SimulationClient
  useRouterLinks: boolean
}) {
  const processes = startingRequest.processes
  const initialLeftQuantum =
    startingRequest.algorithm === 'rr' ? String(startingRequest.timeQuantum) : '2'
  const initialRightAlgorithm = defaultRightAlgorithm(startingRequest.algorithm)

  const [mode, setMode] = useState<'compact' | 'expanded'>('compact')
  const [highlightedProcessId, setHighlightedProcessId] = useState<string | null>(null)

  const [left, setLeft] = useState<SideState>({
    algorithm: startingRequest.algorithm,
    timeQuantum: initialLeftQuantum,
    response: null,
    isLoading: true,
    error: null,
  })

  const [right, setRight] = useState<SideState>({
    algorithm: initialRightAlgorithm,
    timeQuantum: '2',
    response: null,
    isLoading: true,
    error: null,
  })

  const requestSeqRef = useRef<{ left: number; right: number }>({ left: 0, right: 0 })

  const executeSide = useCallback(
    (side: 'left' | 'right', algorithm: Algorithm, quantumStr: string) => {
      const setSide = side === 'left' ? setLeft : setRight
      const seq = ++requestSeqRef.current[side]
      const quantum = algorithm === 'rr' ? Number(quantumStr.trim()) : 2
      const request = buildSimulationRequest(processes, algorithm, quantum)

      setSide((prev) => ({ ...prev, isLoading: true, error: null }))

      void runSimulation(request)
        .then((response) => {
          if (requestSeqRef.current[side] !== seq) return
          setSide((prev) => ({ ...prev, response, isLoading: false, error: null }))
        })
        .catch((err: unknown) => {
          if (requestSeqRef.current[side] !== seq) return
          const message = err instanceof Error ? err.message : 'Failed to run simulation.'
          setSide((prev) => ({ ...prev, isLoading: false, error: message }))
        })
    },
    [processes, runSimulation],
  )

  useEffect(() => {
    let mounted = true
    // Skip the initial requests if React cleans up this effect before it settles.
    queueMicrotask(() => {
      if (!mounted) return
      executeSide('left', startingRequest.algorithm, initialLeftQuantum)
      executeSide('right', initialRightAlgorithm, '2')
    })
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleAlgorithmChange(side: 'left' | 'right', nextAlgorithm: Algorithm) {
    const current = side === 'left' ? left : right
    const setSide = side === 'left' ? setLeft : setRight
    const nextQuantum = isValidQuantum(current.timeQuantum) ? current.timeQuantum : '2'

    setSide((prev) => ({
      ...prev,
      algorithm: nextAlgorithm,
      timeQuantum: nextQuantum,
    }))
    executeSide(side, nextAlgorithm, nextQuantum)
  }

  function handleQuantumChange(side: 'left' | 'right', nextQuantum: string) {
    const current = side === 'left' ? left : right
    const setSide = side === 'left' ? setLeft : setRight

    setSide((prev) => ({ ...prev, timeQuantum: nextQuantum }))
    if (current.algorithm === 'rr' && isValidQuantum(nextQuantum)) {
      executeSide(side, 'rr', nextQuantum)
    }
  }

  const sharedMaxTime = useMemo(() => {
    const max = Math.max(maxEndTime(left.response), maxEndTime(right.response))
    return max > 0 ? max : undefined
  }, [left.response, right.response])

  const backClass =
    'manual-btn inline-flex h-10 items-center gap-2 px-4 text-[15px] text-ink'

  return (
    <main className="mx-auto min-w-0 max-w-[1440px] px-4 pt-8 pb-10 font-mono text-ink sm:px-10">
      {/* Page header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <h1 className="text-3xl leading-none font-bold tracking-tight sm:text-4xl">
          Compare
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          {/* Compact / Expanded shared toggle */}
          <div
            role="group"
            aria-label="Timeline view mode"
            className="inline-flex border border-line bg-paper-field"
          >
            <button
              type="button"
              aria-pressed={mode === 'compact'}
              onClick={() => setMode('compact')}
              className={`h-10 px-4 text-sm font-bold transition-colors ${
                mode === 'compact'
                  ? 'bg-paper-selected text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Compact
            </button>
            <button
              type="button"
              aria-pressed={mode === 'expanded'}
              onClick={() => setMode('expanded')}
              className={`h-10 border-l border-line px-4 text-sm font-bold transition-colors ${
                mode === 'expanded'
                  ? 'bg-paper-selected text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Expanded
            </button>
          </div>

          {useRouterLinks ? (
            <Link to="/" className={backClass}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Simulator</span>
            </Link>
          ) : (
            <a href="/" className={backClass}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Simulator</span>
            </a>
          )}
        </div>
      </header>

      {/* Side-by-side panels */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ComparisonPanel
          side="left"
          label="Algorithm A"
          algorithm={left.algorithm}
          timeQuantum={left.timeQuantum}
          response={left.response}
          peerAverages={right.response?.averages ?? null}
          mode={mode}
          maxTime={sharedMaxTime}
          highlightedProcessId={highlightedProcessId}
          onHoverProcess={setHighlightedProcessId}
          isLoading={left.isLoading}
          error={left.error}
          onAlgorithmChange={(alg) => handleAlgorithmChange('left', alg)}
          onTimeQuantumChange={(val) => handleQuantumChange('left', val)}
        />

        <ComparisonPanel
          side="right"
          label="Algorithm B"
          algorithm={right.algorithm}
          timeQuantum={right.timeQuantum}
          response={right.response}
          peerAverages={left.response?.averages ?? null}
          mode={mode}
          maxTime={sharedMaxTime}
          highlightedProcessId={highlightedProcessId}
          onHoverProcess={setHighlightedProcessId}
          isLoading={right.isLoading}
          error={right.error}
          onAlgorithmChange={(alg) => handleAlgorithmChange('right', alg)}
          onTimeQuantumChange={(val) => handleQuantumChange('right', val)}
        />
      </div>
    </main>
  )
}

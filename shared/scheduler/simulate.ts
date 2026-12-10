import type {
  Algorithm,
  ProcessInput,
  ProcessResult,
  SimulationRequest,
  SimulationResponse,
  TimelineBlock,
} from '../contracts/simulation'
import {
  mergeTimeline,
  preemptivePriorityTimeline,
  roundRobinTimeline,
  srtfTimeline,
  TimelineTooLarge,
} from './preemptive'
import {
  fcfsTimeline,
  indexProcesses,
  priorityTimeline,
  sjfTimeline,
} from './run-to-completion'

export {
  fcfsTimeline,
  mergeTimeline,
  preemptivePriorityTimeline,
  priorityTimeline,
  roundRobinTimeline,
  sjfTimeline,
  srtfTimeline,
  TimelineTooLarge,
}

export type AlgorithmTimeline = (request: SimulationRequest) => TimelineBlock[]

export type AlgorithmRegistry = Record<Algorithm, AlgorithmTimeline>

export function buildSimulationResponse(
  processes: ProcessInput[],
  rawTimeline: TimelineBlock[],
): SimulationResponse {
  const indexed = indexProcesses(processes)
  const timeline = mergeTimeline(rawTimeline)
  const firstStarts = new Map<string, number>()
  const completionTimes = new Map<string, number>()

  for (const block of timeline) {
    if (block.processId === null) continue
    if (!firstStarts.has(block.processId)) {
      firstStarts.set(block.processId, block.start)
    }
    completionTimes.set(block.processId, block.end)
  }

  const results: ProcessResult[] = indexed.map((p) => {
    const completionTime = completionTimes.get(p.processId) ?? p.arrivalTime
    const firstStart = firstStarts.get(p.processId) ?? p.arrivalTime
    const turnaroundTime = completionTime - p.arrivalTime
    const waitingTime = turnaroundTime - p.burstTime
    const responseTime = firstStart - p.arrivalTime
    return {
      processId: p.processId,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    }
  })

  const count = results.length
  const totalTurnaround = results.reduce((sum, r) => sum + r.turnaroundTime, 0)
  const totalWaiting = results.reduce((sum, r) => sum + r.waitingTime, 0)

  return {
    timeline,
    results,
    averages: {
      turnaroundTime: count > 0 ? totalTurnaround / count : 0,
      waitingTime: count > 0 ? totalWaiting / count : 0,
    },
  }
}

const defaultAlgorithms: AlgorithmRegistry = {
  fcfs: (request) => fcfsTimeline(request.processes),
  sjf: (request) => sjfTimeline(request.processes),
  priority: (request) => priorityTimeline(request.processes),
  srtf: (request) => srtfTimeline(request.processes),
  'preemptive-priority': (request) => preemptivePriorityTimeline(request.processes),
  rr: (request) =>
    roundRobinTimeline(
      request.processes,
      request.algorithm === 'rr' ? request.timeQuantum : 1,
    ),
}

export function createScheduler(
  algorithms: Partial<AlgorithmRegistry> = {},
): (request: SimulationRequest) => SimulationResponse {
  const registry: AlgorithmRegistry = { ...defaultAlgorithms, ...algorithms }
  return (request) => buildSimulationResponse(request.processes, registry[request.algorithm](request))
}

export const simulate = createScheduler()

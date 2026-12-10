import type { ProcessInput, TimelineBlock } from '../contracts/simulation'

export interface IndexedProcess extends ProcessInput {
  index: number
  processId: string
}

export function indexProcesses(processes: ProcessInput[]): IndexedProcess[] {
  return processes.map((p, index) => ({
    ...p,
    index,
    processId: `P${index + 1}`,
  }))
}

export function compareByArrivalThenIndex(a: IndexedProcess, b: IndexedProcess): number {
  return a.arrivalTime - b.arrivalTime || a.index - b.index
}

export function fcfsTimeline(processes: ProcessInput[]): TimelineBlock[] {
  const ordered = indexProcesses(processes).sort(compareByArrivalThenIndex)
  const timeline: TimelineBlock[] = []
  let clock = 0

  for (const p of ordered) {
    if (clock < p.arrivalTime) {
      timeline.push({ processId: null, start: clock, end: p.arrivalTime })
      clock = p.arrivalTime
    }
    const end = clock + p.burstTime
    timeline.push({ processId: p.processId, start: clock, end })
    clock = end
  }

  return timeline
}

function buildNonPreemptiveTimeline(
  processes: ProcessInput[],
  compareCandidates: (a: IndexedProcess, b: IndexedProcess) => number,
): TimelineBlock[] {
  const indexed = indexProcesses(processes)
  const remaining = new Set(indexed.map((p) => p.index))
  const timeline: TimelineBlock[] = []
  let clock = 0

  while (remaining.size > 0) {
    const arrived = indexed.filter((p) => remaining.has(p.index) && p.arrivalTime <= clock)
    if (arrived.length === 0) {
      const nextArrival = Math.min(
        ...indexed.filter((p) => remaining.has(p.index)).map((p) => p.arrivalTime),
      )
      timeline.push({ processId: null, start: clock, end: nextArrival })
      clock = nextArrival
      continue
    }

    arrived.sort((a, b) => compareCandidates(a, b) || compareByArrivalThenIndex(a, b))
    const chosen = arrived[0]
    const end = clock + chosen.burstTime
    timeline.push({ processId: chosen.processId, start: clock, end })
    remaining.delete(chosen.index)
    clock = end
  }

  return timeline
}

export function sjfTimeline(processes: ProcessInput[]): TimelineBlock[] {
  return buildNonPreemptiveTimeline(processes, (a, b) => a.burstTime - b.burstTime)
}

export function priorityTimeline(processes: ProcessInput[]): TimelineBlock[] {
  return buildNonPreemptiveTimeline(processes, (a, b) => a.priority - b.priority)
}

import type { Algorithm, ProcessInput, TimelineBlock } from '../../../shared/contracts/simulation'

export const exampleProcesses: ProcessInput[] = [
  { arrivalTime: 0, burstTime: 7, priority: 3 },
  { arrivalTime: 1, burstTime: 4, priority: 4 },
  { arrivalTime: 2, burstTime: 2, priority: 2 },
  { arrivalTime: 3, burstTime: 3, priority: 1 },
]

export const exampleQuantum = 2

function timeline(...blocks: [string, number, number][]): TimelineBlock[] {
  return blocks.map(([processId, start, end]) => ({ processId, start, end }))
}

export const workedExamples: Record<Algorithm, {
  dispatch: string
  ties: string
  walkthrough: string
  timeline: TimelineBlock[]
}> = {
  fcfs: {
    dispatch: 'Run the first process to arrive and let it finish before taking the next one.',
    ties: 'Processes that arrive together run in workload order.',
    walkthrough: 'P1 starts at time 0 and finishes at 7. P2, P3, and P4 run in arrival order.',
    timeline: timeline(['P1', 0, 7], ['P2', 7, 11], ['P3', 11, 13], ['P4', 13, 16]),
  },
  sjf: {
    dispatch: 'When the CPU is free, run the ready process with the shortest burst to completion.',
    ties: 'For equal bursts, choose the earlier arrival, then the earlier row in the workload.',
    walkthrough: 'P1 is the only process ready at time 0. When it finishes at 7, P3 has the shortest burst, followed by P4 and P2.',
    timeline: timeline(['P1', 0, 7], ['P3', 7, 9], ['P4', 9, 12], ['P2', 12, 16]),
  },
  srtf: {
    dispatch: 'Run the ready process with the least time remaining. An arrival with less time remaining takes over the CPU.',
    ties: 'Keep the running process on a tie. When choosing a new process, use arrival time, then workload order.',
    walkthrough: 'P2 takes over from P1 at time 1. P3 takes over from P2 at 2 and finishes at 4. P2 resumes at 4, ahead of P4 because their remaining times tie and P2 arrived first. P4 and P1 finish the schedule.',
    timeline: timeline(['P1', 0, 1], ['P2', 1, 2], ['P3', 2, 4], ['P2', 4, 7], ['P4', 7, 10], ['P1', 10, 16]),
  },
  priority: {
    dispatch: 'When the CPU is free, run the ready process with the highest priority to completion. Lower numbers mean higher priority.',
    ties: 'For equal priorities, choose the earlier arrival, then the earlier row in the workload.',
    walkthrough: 'P1 runs from time 0 to 7. All other processes are ready by then, so P4 (priority 1) runs next, followed by P3 (2) and P2 (4).',
    timeline: timeline(['P1', 0, 7], ['P4', 7, 10], ['P3', 10, 12], ['P2', 12, 16]),
  },
  rr: {
    dispatch: 'Take the process at the front of the ready queue and run it for one quantum or until it finishes. Return unfinished processes to the back.',
    ties: 'Enqueue simultaneous arrivals in workload order. At a slice boundary, enqueue arrivals before returning the unfinished process.',
    walkthrough: 'With a quantum of 2, P1 runs from time 0 to 2. P2 is already waiting, and P3 joins the queue at 2 before P1 returns to the back. The queue continues rotating until P1 finishes at 16.',
    timeline: timeline(
      ['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 8], ['P4', 8, 10],
      ['P2', 10, 12], ['P1', 12, 14], ['P4', 14, 15], ['P1', 15, 16],
    ),
  },
  'preemptive-priority': {
    dispatch: 'Run the ready process with the highest priority. An arrival with a lower priority number takes over the CPU.',
    ties: 'Keep the running process on a tie. When choosing a new process, use arrival time, then workload order.',
    walkthrough: 'P1 starts at time 0. P3 takes over at 2 and P4 takes over at 3. P4 finishes at 6, then P3 and P1 resume in priority order. P2 runs last.',
    timeline: timeline(['P1', 0, 2], ['P3', 2, 3], ['P4', 3, 6], ['P3', 6, 7], ['P1', 7, 12], ['P2', 12, 16]),
  },
}

export function isExampleAlgorithm(value: string | null | undefined): value is Algorithm {
  return typeof value === 'string' && Object.hasOwn(workedExamples, value)
}

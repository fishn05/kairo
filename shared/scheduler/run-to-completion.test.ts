import { describe, expect, it, vi } from 'vitest'
import type { ProcessInput, TimelineBlock } from '../contracts/simulation'
import { FCFS_FIXTURE } from '../../src/shared/fixtures/simulation-fixtures'
import {
  buildSimulationResponse,
  createScheduler,
  fcfsTimeline,
  priorityTimeline,
  simulate,
  sjfTimeline,
} from './simulate'

describe('FCFS and scheduler entry point', () => {
  it('reproduces the full FCFS fixture response including Idle intervals at 0-2 and 14-16', () => {
    expect(fcfsTimeline(FCFS_FIXTURE.request.processes)).toEqual(
      FCFS_FIXTURE.response.timeline,
    )
    expect(simulate(FCFS_FIXTURE.request)).toEqual(FCFS_FIXTURE.response)
  })

  it('breaks same-arrival ties by lower process number, ordering P2 before P10', () => {
    const sameArrivalPair: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 2, priority: 1 },
      { arrivalTime: 0, burstTime: 3, priority: 1 },
    ]

    expect(fcfsTimeline(sameArrivalPair)).toEqual([
      { processId: 'P1', start: 0, end: 2 },
      { processId: 'P2', start: 2, end: 5 },
    ])

    // P2 (index 1) and P10 (index 9) both arrive at t=1; P2 must run before P10.
    const tenProcesses: ProcessInput[] = Array.from({ length: 10 }, (_, index) => ({
      arrivalTime: index === 1 || index === 9 ? 1 : index === 0 ? 0 : 2,
      burstTime: 1,
      priority: 1,
    }))

    const order = fcfsTimeline(tenProcesses).map((block) => block.processId)
    expect(order.slice(0, 3)).toEqual(['P1', 'P2', 'P10'])
    expect(order.indexOf('P2')).toBeLessThan(order.indexOf('P10'))
  })

  it('computes metrics from first start and last end with unrounded averages and supports registering algorithm modules', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 3, priority: 1 },
      { arrivalTime: 1, burstTime: 1, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    const splitTimeline: TimelineBlock[] = [
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P2', start: 1, end: 2 },
      { processId: 'P3', start: 2, end: 3 },
      { processId: 'P1', start: 3, end: 5 },
    ]

    const direct = buildSimulationResponse(processes, splitTimeline)
    expect(direct.results[0]).toEqual({
      processId: 'P1',
      arrivalTime: 0,
      burstTime: 3,
      completionTime: 5,
      turnaroundTime: 5,
      waitingTime: 2,
      responseTime: 0,
    })
    expect(direct.averages.turnaroundTime).toBe(7 / 3)
    expect(direct.averages.waitingTime).toBe(2 / 3)

    const customModule = vi.fn(() => splitTimeline)
    const scheduler = createScheduler({ srtf: customModule })
    const response = scheduler({ algorithm: 'srtf', processes })

    expect(customModule).toHaveBeenCalledTimes(1)
    expect(response).toEqual(direct)
  })
})

describe('Shortest Job First (SJF)', () => {
  it('picks the smallest burst among arrived processes and resolves burst ties by arrival then process number', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 3, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    const timeline = sjfTimeline(processes)
    expect(timeline).toEqual([
      { processId: 'P1', start: 0, end: 3 },
      { processId: 'P4', start: 3, end: 4 },
      { processId: 'P2', start: 4, end: 6 },
      { processId: 'P3', start: 6, end: 8 },
    ])

    const response = simulate({ algorithm: 'sjf', processes })
    expect(response.timeline).toEqual(timeline)
    expect(response.results).toEqual([
      {
        processId: 'P1',
        arrivalTime: 0,
        burstTime: 3,
        completionTime: 3,
        turnaroundTime: 3,
        waitingTime: 0,
        responseTime: 0,
      },
      {
        processId: 'P2',
        arrivalTime: 1,
        burstTime: 2,
        completionTime: 6,
        turnaroundTime: 5,
        waitingTime: 3,
        responseTime: 3,
      },
      {
        processId: 'P3',
        arrivalTime: 1,
        burstTime: 2,
        completionTime: 8,
        turnaroundTime: 7,
        waitingTime: 5,
        responseTime: 5,
      },
      {
        processId: 'P4',
        arrivalTime: 2,
        burstTime: 1,
        completionTime: 4,
        turnaroundTime: 2,
        waitingTime: 1,
        responseTime: 1,
      },
    ])
    expect(response.averages).toEqual({ turnaroundTime: 4.25, waitingTime: 2.25 })
  })

  it('starts with an Idle 0-2 block when the only process arrives at 2', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 2, burstTime: 3, priority: 1 },
    ]

    expect(sjfTimeline(processes)).toEqual([
      { processId: null, start: 0, end: 2 },
      { processId: 'P1', start: 2, end: 5 },
    ])
  })

  it('resolves equal-burst ties by earlier arrival before process number', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 4, priority: 1 },
      { arrivalTime: 2, burstTime: 2, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
    ]

    expect(sjfTimeline(processes)).toEqual([
      { processId: 'P1', start: 0, end: 4 },
      { processId: 'P3', start: 4, end: 6 },
      { processId: 'P2', start: 6, end: 8 },
    ])
  })
})

describe('Non-preemptive Priority Scheduling', () => {
  it('keeps the running process until completion and chooses the lowest numeric priority at dispatch', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 4, priority: 3 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 1, burstTime: 1, priority: 1 },
    ]

    const timeline = priorityTimeline(processes)
    expect(timeline).toEqual([
      { processId: 'P1', start: 0, end: 4 },
      { processId: 'P2', start: 4, end: 6 },
      { processId: 'P3', start: 6, end: 7 },
    ])

    const response = simulate({ algorithm: 'priority', processes })
    expect(response.timeline).toEqual(timeline)
    expect(response.results).toEqual([
      {
        processId: 'P1',
        arrivalTime: 0,
        burstTime: 4,
        completionTime: 4,
        turnaroundTime: 4,
        waitingTime: 0,
        responseTime: 0,
      },
      {
        processId: 'P2',
        arrivalTime: 1,
        burstTime: 2,
        completionTime: 6,
        turnaroundTime: 5,
        waitingTime: 3,
        responseTime: 3,
      },
      {
        processId: 'P3',
        arrivalTime: 1,
        burstTime: 1,
        completionTime: 7,
        turnaroundTime: 6,
        waitingTime: 5,
        responseTime: 5,
      },
    ])
    expect(response.averages.turnaroundTime).toBe(5)
    expect(response.averages.waitingTime).toBe(8 / 3)
  })

  it('starts with an Idle block when there is an initial arrival gap and resolves priority ties by arrival then process number', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 3, burstTime: 2, priority: 2 },
      { arrivalTime: 4, burstTime: 2, priority: 1 },
      { arrivalTime: 3, burstTime: 1, priority: 1 },
    ]

    expect(priorityTimeline(processes)).toEqual([
      { processId: null, start: 0, end: 3 },
      { processId: 'P3', start: 3, end: 4 },
      { processId: 'P2', start: 4, end: 6 },
      { processId: 'P1', start: 6, end: 8 },
    ])
  })
})

import { describe, expect, it } from 'vitest'
import { decodeWorkload, defaultWorkload, encodeWorkload, validateWorkload } from './workload'
import type { ProcessField } from './types'

describe('validateWorkload', () => {
  it('round-trips a Round Robin workload through query parameters', () => {
    const draft = {
      ...defaultWorkload(),
      algorithm: 'rr' as const,
      timeQuantum: '3',
    }
    const restored = decodeWorkload(encodeWorkload(draft))
    expect(restored).toEqual(draft)
  })

  it('falls back for malformed or oversized URL workloads', () => {
    expect(decodeWorkload(new URLSearchParams('algorithm=rr&quantum=3&processes=-1:1:1'))).toBeNull()
    expect(decodeWorkload(new URLSearchParams('algorithm=srtf&processes=1:0:1'))).toBeNull()
    expect(decodeWorkload(new URLSearchParams('algorithm=srtf&processes=1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1|1:1:1'))).toBeNull()
  })
  it('converts the default draft into the SRTF fixture request', () => {
    expect(validateWorkload(defaultWorkload())).toEqual({
      request: {
        algorithm: 'srtf',
        processes: [
          { arrivalTime: 2, burstTime: 6, priority: 2 },
          { arrivalTime: 4, burstTime: 2, priority: 1 },
          { arrivalTime: 5, burstTime: 4, priority: 3 },
          { arrivalTime: 16, burstTime: 2, priority: 2 },
        ],
      },
    })
  })

  it('includes a numeric quantum only for Round Robin', () => {
    const draft = { ...defaultWorkload(), algorithm: 'rr' as const }
    expect(validateWorkload(draft).request).toMatchObject({ algorithm: 'rr', timeQuantum: 2 })
    expect(validateWorkload({ ...draft, algorithm: 'fcfs' }).request).not.toHaveProperty('timeQuantum')
    expect(validateWorkload({ ...draft, timeQuantum: '0' }).errors).toHaveProperty('timeQuantum')
  })

  it.each<[ProcessField, string]>([
    ['burstTime', '0'],
    ['arrivalTime', '-1'],
    ['priority', ''],
    ['burstTime', '1.5'],
  ])('rejects %s=%j without changing the draft', (field, value) => {
    const draft = defaultWorkload()
    draft.processes[1][field] = value
    const original = structuredClone(draft)
    const validation = validateWorkload(draft)

    expect(validation.request).toBeUndefined()
    expect(validation.errors?.[`processes[1].${field}`]).toBeTruthy()
    expect(draft).toEqual(original)
  })

  it.each([0, 11])('rejects a process count of %i', (count) => {
    const draft = defaultWorkload()
    draft.processes = Array.from({ length: count }, () => ({ ...draft.processes[0] }))
    expect(validateWorkload(draft).errors).toHaveProperty('processes')
  })
})

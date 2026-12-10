import type { Algorithm, SimulationRequest } from '../../../shared/contracts/simulation'
import type { FieldErrors, ProcessDraft, ProcessField, WorkloadDraft } from './types'

export const PROCESS_LIMITS = { min: 1, max: 10 }

export const algorithms: Record<Algorithm, string> = {
  fcfs: 'First-Come, First-Served',
  sjf: 'Shortest Job First',
  srtf: 'Shortest Remaining Time First',
  priority: 'Non-preemptive Priority',
  rr: 'Round Robin',
  'preemptive-priority': 'Preemptive Priority',
}

export const algorithmGroups: ReadonlyArray<{
  label: 'Non-preemptive' | 'Preemptive'
  preemptive: boolean
  algorithms: ReadonlyArray<Algorithm>
}> = [
  { label: 'Non-preemptive', preemptive: false, algorithms: ['fcfs', 'sjf', 'priority'] },
  { label: 'Preemptive', preemptive: true, algorithms: ['srtf', 'rr', 'preemptive-priority'] },
]

export function isPreemptiveAlgorithm(algorithm: Algorithm): boolean {
  return algorithm === 'srtf' || algorithm === 'rr' || algorithm === 'preemptive-priority'
}

export function algorithmPreemptionLabel(algorithm: Algorithm): 'Preemptive' | 'Non-preemptive' {
  return isPreemptiveAlgorithm(algorithm) ? 'Preemptive' : 'Non-preemptive'
}

export const processFields: { name: ProcessField; label: string }[] = [
  { name: 'arrivalTime', label: 'Arrival' },
  { name: 'burstTime', label: 'Burst' },
  { name: 'priority', label: 'Priority' },
]

export function createProcess(): ProcessDraft {
  return { arrivalTime: '0', burstTime: '1', priority: '1' }
}

export function defaultWorkload(): WorkloadDraft {
  return {
    algorithm: 'srtf',
    processes: [
      { arrivalTime: '2', burstTime: '6', priority: '2' },
      { arrivalTime: '4', burstTime: '2', priority: '1' },
      { arrivalTime: '5', burstTime: '4', priority: '3' },
      { arrivalTime: '16', burstTime: '2', priority: '2' },
    ],
    timeQuantum: '2',
  }
}

export function processPath(index: number, field: ProcessField) {
  return `processes[${index}].${field}`
}

function readInteger(raw: string, min: number, path: string, errors: FieldErrors) {
  const value = Number(raw.trim())
  if (!/^\d+$/.test(raw.trim()) || !Number.isSafeInteger(value) || value < min) {
    errors[path] = min === 0 ? 'Enter a whole number of 0 or more.' : 'Enter a whole number of 1 or more.'
  }
  return value
}

export function validateWorkload(draft: WorkloadDraft):
  | { request: SimulationRequest; errors?: never }
  | { request?: never; errors: FieldErrors } {
  const errors: FieldErrors = {}
  if (draft.processes.length < PROCESS_LIMITS.min || draft.processes.length > PROCESS_LIMITS.max) {
    errors.processes = 'Choose between 1 and 10 processes.'
  }

  const processes = draft.processes.map((process, index) => ({
    arrivalTime: readInteger(process.arrivalTime, 0, processPath(index, 'arrivalTime'), errors),
    burstTime: readInteger(process.burstTime, 1, processPath(index, 'burstTime'), errors),
    priority: readInteger(process.priority, 1, processPath(index, 'priority'), errors),
  }))
  const request: SimulationRequest = draft.algorithm === 'rr'
    ? { algorithm: 'rr', processes, timeQuantum: readInteger(draft.timeQuantum, 1, 'timeQuantum', errors) }
    : { algorithm: draft.algorithm, processes }

  return Object.keys(errors).length ? { errors } : { request }
}

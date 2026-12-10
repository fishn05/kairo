import {
  SNAPSHOT_VERSION,
  type ListSavedRunsResponse,
  type SaveRunRequest,
  type SavedRunSnapshot,
  type SavedRunSummary,
} from '../../../shared/contracts/saved-run'
import type { Algorithm, SimulationRequest } from '../../../shared/contracts/simulation'
import { simulate } from '../../../shared/scheduler/simulate'

export interface SavedRunsClient {
  list(): Promise<SavedRunSummary[]>
  get(runId: string): Promise<SavedRunSnapshot>
  save(request: SimulationRequest, idempotencyKey?: string): Promise<SavedRunSnapshot>
  delete(runId: string): Promise<void>
  clearCache?(): void
}

interface SessionCache {
  token: string
  list: SavedRunSummary[] | null
  inFlightList: Promise<SavedRunSummary[]> | null
  snapshots: Map<string, SavedRunSnapshot>
  inFlightGets: Map<string, Promise<SavedRunSnapshot>>
}

export function createSavedRunsHttpClient(getAccessToken: () => Promise<string | null>): SavedRunsClient {
  let sessionCache: SessionCache | null = null

  function clearCache() {
    sessionCache = null
  }

  async function getSessionCache(): Promise<SessionCache> {
    const token = await getAccessToken()
    if (!token) {
      clearCache()
      throw new Error('Sign in to access saved runs.')
    }
    // Requests finishing after a session change still reference their original cache.
    if (sessionCache?.token !== token) {
      sessionCache = {
        token,
        list: null,
        inFlightList: null,
        snapshots: new Map(),
        inFlightGets: new Map(),
      }
    }
    return sessionCache
  }

  async function request<T>(token: string, path = '', options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const response = await fetch(`/api/runs${path}`, { ...options, headers })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string; errors?: Array<{ message?: string }> } | null
      throw new Error(body?.message ?? body?.errors?.[0]?.message ?? 'The saved-run request failed. Try again.')
    }
    return response.status === 204 ? undefined as T : response.json()
  }

  return {
    async list() {
      const cache = await getSessionCache()
      if (cache.list !== null) return cache.list
      if (cache.inFlightList) return cache.inFlightList
      cache.inFlightList = request<ListSavedRunsResponse>(cache.token)
        .then((res) => {
          cache.list = res.runs
          return cache.list
        })
        .finally(() => {
          cache.inFlightList = null
        })
      return cache.inFlightList
    },
    async get(runId) {
      const cache = await getSessionCache()
      const cached = cache.snapshots.get(runId)
      if (cached) return cached
      const inFlight = cache.inFlightGets.get(runId)
      if (inFlight) return inFlight
      const promise = request<SavedRunSnapshot>(cache.token, `/${encodeURIComponent(runId)}`)
        .then((snapshot) => {
          cache.snapshots.set(runId, snapshot)
          return snapshot
        })
        .finally(() => {
          cache.inFlightGets.delete(runId)
        })
      cache.inFlightGets.set(runId, promise)
      return promise
    },
    async save(workload: SaveRunRequest, key) {
      if (!key) throw new Error('The save is missing its retry key.')
      const cache = await getSessionCache()
      const snapshot = await request<SavedRunSnapshot>(cache.token, '', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify(workload),
      })
      cache.snapshots.set(snapshot.runId, snapshot)
      if (cache.list !== null) {
        cache.list = [
          toSavedRunSummary(snapshot),
          ...cache.list.filter((item) => item.runId !== snapshot.runId),
        ]
      }
      return snapshot
    },
    async delete(runId) {
      const cache = await getSessionCache()
      await request<void>(cache.token, `/${encodeURIComponent(runId)}`, { method: 'DELETE' })
      cache.snapshots.delete(runId)
      if (cache.list !== null) {
        cache.list = cache.list.filter((item) => item.runId !== runId)
      }
    },
    clearCache,
  }
}

export const ALGORITHM_LABELS: Record<Algorithm, string> = {
  fcfs: 'FCFS',
  sjf: 'SJF',
  srtf: 'SRTF',
  priority: 'Priority',
  rr: 'Round Robin',
  'preemptive-priority': 'Preemptive Priority',
}

export function toSavedRunSummary(snapshot: SavedRunSnapshot): SavedRunSummary {
  return {
    runId: snapshot.runId,
    createdAt: snapshot.createdAt,
    snapshotVersion: snapshot.snapshotVersion,
    algorithm: snapshot.request.algorithm,
    processCount: snapshot.request.processes.length,
    averages: snapshot.response.averages,
  }
}

const SAMPLE_PROCESSES = [
  { arrivalTime: 2, burstTime: 6, priority: 2 },
  { arrivalTime: 4, burstTime: 2, priority: 1 },
  { arrivalTime: 5, burstTime: 4, priority: 3 },
  { arrivalTime: 16, burstTime: 2, priority: 2 },
]

export const SAMPLE_SAVED_RUNS: SavedRunSnapshot[] = [
  {
    runId: 'run-srtf-sample',
    createdAt: '2026-12-01T00:30:00.000Z',
    snapshotVersion: SNAPSHOT_VERSION,
    request: {
      algorithm: 'srtf',
      processes: SAMPLE_PROCESSES,
    },
    response: {
      timeline: [
        { processId: null, start: 0, end: 2 },
        { processId: 'P1', start: 2, end: 4 },
        { processId: 'P2', start: 4, end: 6 },
        { processId: 'P1', start: 6, end: 10 },
        { processId: 'P3', start: 10, end: 14 },
        { processId: null, start: 14, end: 16 },
        { processId: 'P4', start: 16, end: 18 },
      ],
      results: [
        { processId: 'P1', arrivalTime: 2, burstTime: 6, completionTime: 10, turnaroundTime: 8, waitingTime: 2, responseTime: 0 },
        { processId: 'P2', arrivalTime: 4, burstTime: 2, completionTime: 6, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
        { processId: 'P3', arrivalTime: 5, burstTime: 4, completionTime: 14, turnaroundTime: 9, waitingTime: 5, responseTime: 5 },
        { processId: 'P4', arrivalTime: 16, burstTime: 2, completionTime: 18, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
      ],
      averages: {
        turnaroundTime: 5.25,
        waitingTime: 1.75,
      },
    },
  },
  {
    runId: 'run-fcfs-sample',
    createdAt: '2026-11-30T22:15:00.000Z',
    snapshotVersion: SNAPSHOT_VERSION,
    request: {
      algorithm: 'fcfs',
      processes: SAMPLE_PROCESSES,
    },
    response: {
      timeline: [
        { processId: null, start: 0, end: 2 },
        { processId: 'P1', start: 2, end: 8 },
        { processId: 'P2', start: 8, end: 10 },
        { processId: 'P3', start: 10, end: 14 },
        { processId: null, start: 14, end: 16 },
        { processId: 'P4', start: 16, end: 18 },
      ],
      results: [
        { processId: 'P1', arrivalTime: 2, burstTime: 6, completionTime: 8, turnaroundTime: 6, waitingTime: 0, responseTime: 0 },
        { processId: 'P2', arrivalTime: 4, burstTime: 2, completionTime: 10, turnaroundTime: 6, waitingTime: 4, responseTime: 4 },
        { processId: 'P3', arrivalTime: 5, burstTime: 4, completionTime: 14, turnaroundTime: 9, waitingTime: 5, responseTime: 5 },
        { processId: 'P4', arrivalTime: 16, burstTime: 2, completionTime: 18, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
      ],
      averages: {
        turnaroundTime: 5.75,
        waitingTime: 2.25,
      },
    },
  },
]

export function createStubSavedRunsClient(
  initialRuns: SavedRunSnapshot[] = SAMPLE_SAVED_RUNS,
  getOwnerId: () => Promise<string | null> = async () => 'demo',
): SavedRunsClient {
  const stores = new Map<string, {
    runs: Map<string, SavedRunSnapshot>
    idempotencyIndex: Map<string, string>
  }>()

  async function getStore() {
    const ownerId = await getOwnerId()
    if (!ownerId) throw new Error('Sign in to access saved runs.')

    const existing = stores.get(ownerId)
    if (existing) return existing

    const store = {
      runs: new Map(initialRuns.map((run) => [run.runId, run])),
      idempotencyIndex: new Map<string, string>(),
    }
    stores.set(ownerId, store)
    return store
  }

  return {
    async list() {
      const { runs } = await getStore()
      return Array.from(runs.values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(toSavedRunSummary)
    },

    async get(runId) {
      const { runs } = await getStore()
      const snapshot = runs.get(runId)
      if (!snapshot) {
        throw new Error(`Saved run ${runId} was not found.`)
      }
      return snapshot
    },

    async save(request, idempotencyKey) {
      const { runs, idempotencyIndex } = await getStore()
      if (idempotencyKey) {
        const existingId = idempotencyIndex.get(idempotencyKey)
        const existing = existingId ? runs.get(existingId) : undefined
        if (existing) {
          return existing
        }
      }

      const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const snapshot: SavedRunSnapshot = {
        runId,
        createdAt: new Date().toISOString(),
        snapshotVersion: SNAPSHOT_VERSION,
        request,
        response: simulate(request),
      }
      runs.set(runId, snapshot)
      if (idempotencyKey) {
        idempotencyIndex.set(idempotencyKey, runId)
      }
      return snapshot
    },

    async delete(runId) {
      const { runs } = await getStore()
      if (!runs.delete(runId)) {
        throw new Error(`Saved run ${runId} was not found.`)
      }
    },
  }
}

export const defaultSavedRunsClient: SavedRunsClient = createStubSavedRunsClient()

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSavedRunsHttpClient, createStubSavedRunsClient, SAMPLE_SAVED_RUNS, toSavedRunSummary } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createSavedRunsHttpClient caching', () => {
  it('caches list() and get(runId) responses and deduplicates concurrent get() calls', async () => {
    const [first, second] = SAMPLE_SAVED_RUNS
    const fetchMock = vi.fn(async (path: string) => {
      if (path === '/api/runs') {
        return Response.json({ runs: [toSavedRunSummary(first), toSavedRunSummary(second)] })
      }
      if (path === `/api/runs/${first.runId}`) {
        return Response.json(first)
      }
      if (path === `/api/runs/${second.runId}`) {
        return Response.json(second)
      }
      throw new Error(`Unexpected path: ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createSavedRunsHttpClient(async () => 'token-1')

    const list1 = await client.list()
    const list2 = await client.list()
    expect(list1).toHaveLength(2)
    expect(list2).toEqual(list1)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [got1a, got1b] = await Promise.all([client.get(first.runId), client.get(first.runId)])
    expect(got1a).toEqual(first)
    expect(got1b).toEqual(first)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const got1c = await client.get(first.runId)
    expect(got1c).toEqual(first)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('updates cache on save() and evicts on delete()', async () => {
    const [first, second] = SAMPLE_SAVED_RUNS
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/runs' && (!init?.method || init.method === 'GET')) {
        return Response.json({ runs: [toSavedRunSummary(first)] })
      }
      if (path === '/api/runs' && init?.method === 'POST') {
        return Response.json(second, { status: 201 })
      }
      if (path === `/api/runs/${second.runId}` && init?.method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createSavedRunsHttpClient(async () => 'token-1')

    expect(await client.list()).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const saved = await client.save(second.request, 'idem-1')
    expect(saved).toEqual(second)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // Both list() and get(second.runId) are now served from cache
    const listAfterSave = await client.list()
    expect(listAfterSave.map((item) => item.runId)).toEqual([second.runId, first.runId])
    expect(await client.get(second.runId)).toEqual(second)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await client.delete(second.runId)
    expect(fetchMock).toHaveBeenCalledTimes(3)

    const listAfterDelete = await client.list()
    expect(listAfterDelete.map((item) => item.runId)).toEqual([first.runId])
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('clears the cache when clearCache() is called or when signed out', async () => {
    const [first] = SAMPLE_SAVED_RUNS
    let token: string | null = 'token-1'
    const fetchMock = vi.fn(async (path: string) => {
      if (path === '/api/runs') return Response.json({ runs: [toSavedRunSummary(first)] })
      return Response.json(first)
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createSavedRunsHttpClient(async () => token)

    await client.list()
    await client.get(first.runId)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    client.clearCache?.()
    await client.list()
    expect(fetchMock).toHaveBeenCalledTimes(3)

    token = null
    await expect(client.get(first.runId)).rejects.toThrow('Sign in to access saved runs.')
    token = 'token-2'
    await client.list()
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('checks the current session before returning a cached list or snapshot', async () => {
    const [first] = SAMPLE_SAVED_RUNS
    let token = 'account-a'
    vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
      const isOwner = new Headers(init.headers).get('Authorization') === 'Bearer account-a'
      if (path === '/api/runs') {
        return Response.json({ runs: isOwner ? [toSavedRunSummary(first)] : [] })
      }
      return isOwner ? Response.json(first) : Response.json({ message: 'Run not found.' }, { status: 404 })
    }))

    const client = createSavedRunsHttpClient(async () => token)
    expect(await client.list()).toEqual([toSavedRunSummary(first)])
    expect(await client.get(first.runId)).toEqual(first)

    token = 'account-b'
    expect(await client.list()).toEqual([])
    await expect(client.get(first.runId)).rejects.toThrow('Run not found.')
    await expect(client.delete(first.runId)).rejects.toThrow('Run not found.')
  })

  it('keeps requests from a previous session out of the next session cache', async () => {
    const [first] = SAMPLE_SAVED_RUNS
    let token = 'account-a'
    let finishList!: (response: Response) => void
    let finishGet!: (response: Response) => void
    const oldList = new Promise<Response>((resolve) => { finishList = resolve })
    const oldGet = new Promise<Response>((resolve) => { finishGet = resolve })
    const fetchMock = vi.fn((path: string, init: RequestInit) => {
      const isOwner = new Headers(init.headers).get('Authorization') === 'Bearer account-a'
      if (path === '/api/runs') {
        return isOwner ? oldList : Promise.resolve(Response.json({ runs: [] }))
      }
      return isOwner ? oldGet : Promise.resolve(Response.json({ message: 'Run not found.' }, { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createSavedRunsHttpClient(async () => token)
    const previousList = client.list()
    const previousGet = client.get(first.runId)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

    client.clearCache?.()
    token = 'account-b'
    expect(await client.list()).toEqual([])
    finishList(Response.json({ runs: [toSavedRunSummary(first)] }))
    finishGet(Response.json(first))
    expect(await previousList).toEqual([toSavedRunSummary(first)])
    expect(await previousGet).toEqual(first)

    expect(await client.list()).toEqual([])
    await expect(client.get(first.runId)).rejects.toThrow('Run not found.')
  })
})

it('reopens a locally saved SRTF run for its owner only', async () => {
  const [example] = SAMPLE_SAVED_RUNS
  let ownerId = 'account-a'
  const client = createStubSavedRunsClient([], async () => ownerId)
  const saved = await client.save(example.request, 'srtf-retry')

  expect((await client.get(saved.runId)).response).toEqual(example.response)
  ownerId = 'account-b'
  expect(await client.list()).toEqual([])
  await expect(client.get(saved.runId)).rejects.toThrow('was not found.')
  await expect(client.delete(saved.runId)).rejects.toThrow('was not found.')
  ownerId = 'account-a'
  expect(await client.get(saved.runId)).toEqual(saved)
})

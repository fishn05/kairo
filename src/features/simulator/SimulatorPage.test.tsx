// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { simulate } from '../../../shared/scheduler/simulate'
import type { SimulationRequest, SimulationResponse } from '../../../shared/contracts/simulation'
import { SRTF_FIXTURE } from '../../shared/fixtures/simulation-fixtures'
import { AuthProvider, createStubAuthClient } from '../account/api'
import { SignInPage } from '../account/SignInPage'
import { SAMPLE_SAVED_RUNS } from '../history/api'
import { SimulatorPage } from './SimulatorPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function CompareProbe() {
  const location = useLocation()
  const state = location.state as { request?: SimulationRequest } | null
  return (
    <div data-testid="compare-probe">
      {state?.request?.algorithm}:{state?.request?.processes.length}
    </div>
  )
}

function renderSimulator(
  initialEntries: Array<string | { pathname: string; state?: unknown }> = ['/'],
  initialUser: { id: string; email: string } | null = null,
  runSimulation?: (request: SimulationRequest, signal: AbortSignal) => Promise<SimulationResponse>,
) {
  const client = createStubAuthClient()
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider client={client} initialUser={initialUser}>
        <Routes>
          <Route path="/" element={<SimulatorPage runSimulation={runSimulation} />} />
          <Route path="/compare" element={<CompareProbe />} />
          <Route
            path="/sign-in"
            element={<SignInPage />}
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('SimulatorPage integration', () => {
  it('synchronizes the SRTF decision log, playhead and live CPU status', async () => {
    const user = userEvent.setup()
    renderSimulator()
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    const log = within(await screen.findByRole('region', { name: 'Scheduling decision log' }))
    const rows = log.getAllByRole('button')
    expect(rows.map(row => row.textContent)).toEqual([
      't = 0Idle (0–2)', 't = 2P1 arrives · P1 starts (2–4)',
      't = 4P2 arrives · P2 preempts P1 (4–6)', 't = 5P3 arrives',
      't = 6P2 completes · P1 resumes (6–10)', 't = 10P1 completes · P3 starts (10–14)',
      't = 14P3 completes · Idle (14–16)', 't = 16P4 arrives · P4 starts (16–18)',
      't = 18P4 completes',
    ])
    await user.click(rows[1])
    await user.click(screen.getByRole('button', { name: 'Step forward' }))
    await user.click(screen.getByRole('button', { name: 'Step forward' }))
    expect(log.getAllByRole('button', { current: 'time' })).toEqual([rows[2]])
    await user.click(rows[5])
    expect(screen.getByTestId('playback-time')).toHaveTextContent('t = 10 / 18')
    expect(screen.getByTestId('live-status-panels')).toHaveTextContent(/On CPUP3/)
  })

  it('hides docked workload during running playback and restores it with results and exports when completed', async () => {
    const user = userEvent.setup()
    renderSimulator()

    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })

    expect(screen.getByTestId('live-status-panels')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run simulation' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('results-panel')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'completed')
    })

    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument()
    expect(screen.getByTestId('results-panel')).toBeInTheDocument()
    expect(screen.getByTestId('export-controls')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save run' })).toBeInTheDocument()
    expect(screen.getByTestId('avg-turnaround')).toHaveTextContent('5.25')
    expect(screen.getByTestId('avg-waiting')).toHaveTextContent('1.75')
  })

  it('navigates to /compare with the submitted request even after editing the draft', async () => {
    const user = userEvent.setup()
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Compare' })).toBeInTheDocument()
    })

    // Edit draft algorithm after run completed
    await user.click(screen.getByRole('combobox', { name: 'Algorithm' }))
    await user.click(screen.getByRole('option', { name: /First-Come, First-Served/i }))
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    expect(screen.getByTestId('compare-probe')).toHaveTextContent('srtf:4')
  })

  it('runs simulations locally without making a network request', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('retries a failed simulation run without losing the draft', async () => {
    const user = userEvent.setup()
    const runSimulation = vi.fn(async (request: SimulationRequest) => simulate(request))
    runSimulation.mockRejectedValueOnce(new Error('Offline'))
    renderSimulator(['/'], null, runSimulation)
    await user.click(screen.getByRole('combobox', { name: 'Algorithm' }))
    await user.click(screen.getByRole('option', { name: /First-Come, First-Served/i }))
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    expect(await screen.findByText('The run could not start. Try again.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Algorithm' })).toHaveAttribute('data-value', 'fcfs')
    expect(runSimulation).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Skip to end' })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))
    expect(await screen.findByTestId('avg-turnaround')).toHaveTextContent('5.75')
    expect(runSimulation).toHaveBeenCalledTimes(2)
    expect(runSimulation.mock.calls[1][0]).toEqual({
      ...SRTF_FIXTURE.request,
      algorithm: 'fcfs',
    })
  })

  it('clears results on Reset even if a previous response arrives later', async () => {
    const user = userEvent.setup()
    let finish: (response: SimulationResponse) => void = () => undefined
    const runSimulation = vi.fn((_request: SimulationRequest, _signal: AbortSignal) => new Promise<SimulationResponse>((resolve) => {
      finish = resolve
    }))
    renderSimulator(['/'], null, runSimulation)
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(runSimulation.mock.calls[0][1].aborted).toBe(true)
    await act(async () => finish(SRTF_FIXTURE.response))
    expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'setup')
    expect(screen.queryByTestId('results-panel')).not.toBeInTheDocument()
  })

  it('redirects guests to /sign-in on Save run and saves directly when signed in', async () => {
    const user = userEvent.setup()
    renderSimulator(['/'], { id: 'u1', email: 'student@kairo.dev' })

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await user.click(screen.getByRole('button', { name: 'Save run' }))

    await waitFor(() => {
      expect(screen.getByText('Run saved to history.')).toBeInTheDocument()
    })
  })

  it('sends guest to /sign-in when clicking Save run', async () => {
    const user = userEvent.setup()
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await user.click(screen.getByRole('button', { name: 'Save run' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    })
    expect(screen.getByText('Sign in to save your completed run.')).toBeInTheDocument()
  })

  it('loads a savedRun from location state directly into the completed view', async () => {
    const savedRun = SAMPLE_SAVED_RUNS[0]
    renderSimulator([{ pathname: '/', state: { savedRun } }])

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'completed')
    })

    expect(screen.getByTestId('results-panel')).toBeInTheDocument()
    expect(screen.getByTestId('avg-turnaround')).toHaveTextContent(
      SRTF_FIXTURE.response.averages.turnaroundTime.toFixed(2),
    )
    expect(screen.getByTestId('avg-waiting')).toHaveTextContent(
      SRTF_FIXTURE.response.averages.waitingTime.toFixed(2),
    )
  })

  it('copies and restores a Round Robin link including quantum', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderSimulator()

    await user.click(screen.getByRole('combobox', { name: 'Algorithm' }))
    await user.click(screen.getByRole('option', { name: /Round Robin/i }))
    await user.clear(screen.getByLabelText('Time quantum'))
    await user.type(screen.getByLabelText('Time quantum'), '3')
    await user.click(screen.getByRole('button', { name: 'Copy link' }))

    expect(await screen.findByText('Link copied to clipboard.')).toBeInTheDocument()
    const copiedUrl = new URL(writeText.mock.calls[0][0])
    expect(copiedUrl.searchParams.get('algorithm')).toBe('rr')
    expect(copiedUrl.searchParams.get('quantum')).toBe('3')
    expect(copiedUrl.searchParams.get('processes')).toContain(':')

    cleanup()
    renderSimulator([copiedUrl.pathname + copiedUrl.search])
    expect(screen.getByRole('combobox', { name: 'Algorithm' })).toHaveAttribute('data-value', 'rr')
    expect(screen.getByLabelText('Time quantum')).toHaveValue('3')
  })

  it('shows malformed URL data by falling back to the default SRTF workload', () => {
    renderSimulator(['/?algorithm=rr&quantum=3&processes=-1:0:1'])
    expect(screen.getByRole('combobox', { name: 'Algorithm' })).toHaveAttribute('data-value', 'srtf')
    expect(screen.getByLabelText('P1 Arrival')).toHaveValue('2')
  })

  it('allows retry after Copy link clipboard rejection', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn()
      .mockRejectedValueOnce(new Error('Clipboard permission denied'))
      .mockResolvedValueOnce(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Copy link failed: Clipboard permission denied')

    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByText('Link copied to clipboard.')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledTimes(2)
  })
})

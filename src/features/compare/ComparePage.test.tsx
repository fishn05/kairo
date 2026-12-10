// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { simulate } from '../../../shared/scheduler/simulate'
import type { SimulationRequest } from '../../../shared/contracts/simulation'
import type { SimulationClient } from '../../shared/api/simulations'
import { FCFS_FIXTURE, SRTF_FIXTURE } from '../../shared/fixtures/simulation-fixtures'
import { ComparePage } from './ComparePage'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (_url, init: RequestInit) => {
    const request: SimulationRequest = JSON.parse(String(init.body))
    return Response.json(simulate(request))
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

const ALL_ALGORITHMS = ['fcfs', 'sjf', 'priority', 'srtf', 'rr', 'preemptive-priority']

describe('ComparePage', () => {
  it('shows SRTF (5.25 / 1.75) and FCFS (5.75 / 2.25) averages for the 4-process sample workload', async () => {
    render(<ComparePage initialRequest={SRTF_FIXTURE.request} />)

    await waitFor(() => {
      expect(screen.getByTestId('compare-left-avg-turnaround')).toHaveTextContent('5.25')
      expect(screen.getByTestId('compare-left-avg-waiting')).toHaveTextContent('1.75')
      expect(screen.getByTestId('compare-right-avg-turnaround')).toHaveTextContent('5.75')
      expect(screen.getByTestId('compare-right-avg-waiting')).toHaveTextContent('2.25')
    })

    const leftSelect = screen.getByTestId('compare-left-algorithm')
    const rightSelect = screen.getByTestId('compare-right-algorithm')
    expect(leftSelect).toHaveAttribute('data-value', 'srtf')
    expect(rightSelect).toHaveAttribute('data-value', 'fcfs')
  })

  it('offers all 6 scheduling algorithms in both selectors', async () => {
    const user = userEvent.setup()
    render(<ComparePage initialRequest={SRTF_FIXTURE.request} />)

    const leftSelect = screen.getByTestId('compare-left-algorithm')
    const rightSelect = screen.getByTestId('compare-right-algorithm')

    for (const select of [leftSelect, rightSelect]) {
      await user.click(select)
      const listbox = screen.getByRole('listbox')
      const groups = within(listbox).getAllByRole('group')
      expect(groups.map((group) => group.querySelector('span')?.textContent)).toEqual([
        'Non-preemptive',
        'Preemptive',
      ])
      const optionValues = within(listbox)
        .getAllByRole('option')
        .map((opt) => opt.getAttribute('data-value'))
      expect(optionValues).toEqual(ALL_ALGORITHMS)
      await user.keyboard('{Escape}')
    }

    expect(screen.getByTestId('compare-left-preemption-badge')).toHaveTextContent('Preemptive')
    expect(screen.getByTestId('compare-right-preemption-badge')).toHaveTextContent('Non-preemptive')

    await waitFor(() => {
      expect(screen.getByTestId('compare-left-avg-turnaround')).toHaveTextContent('5.25')
    })
  })

  it('only invokes runSimulation for the changed side and preserves the other side', async () => {
    const user = userEvent.setup()
    const spyClient: SimulationClient = vi.fn(async (req) => simulate(req))

    render(
      <StrictMode>
        <ComparePage initialRequest={SRTF_FIXTURE.request} runSimulation={spyClient} />
      </StrictMode>,
    )

    await waitFor(() => {
      expect(spyClient).toHaveBeenCalledTimes(2)
    })
    expect(spyClient).toHaveBeenNthCalledWith(1, SRTF_FIXTURE.request)
    expect(spyClient).toHaveBeenNthCalledWith(2, FCFS_FIXTURE.request)

    const leftPanel = screen.getByTestId('comparison-panel-left')
    const leftTurnaroundBefore = screen.getByTestId('compare-left-avg-turnaround').textContent

    // Change only the right side to Round Robin
    const rightSelect = screen.getByTestId('compare-right-algorithm')
    await user.click(rightSelect)
    await user.click(screen.getByRole('option', { name: /Round Robin/i }))

    await waitFor(() => {
      expect(spyClient).toHaveBeenCalledTimes(3)
    })
    expect(spyClient).toHaveBeenNthCalledWith(3, {
      algorithm: 'rr',
      processes: SRTF_FIXTURE.request.processes,
      timeQuantum: 2,
    })

    // Left side remains SRTF and untouched
    expect(screen.getByTestId('compare-left-algorithm')).toHaveAttribute('data-value', 'srtf')
    expect(within(leftPanel).getByTestId('compare-left-avg-turnaround')).toHaveTextContent(
      leftTurnaroundBefore!,
    )

    // Quantum input appears only on the right side
    expect(screen.queryByTestId('compare-left-quantum')).not.toBeInTheDocument()
    expect(screen.getByTestId('compare-right-quantum')).toHaveValue('2')
  })

  it('reads workload from router location state and defaults right side to srtf when left is fcfs', async () => {
    const customRequest: SimulationRequest = {
      algorithm: 'fcfs',
      processes: SRTF_FIXTURE.request.processes,
    }

    render(
      <MemoryRouter initialEntries={[{ pathname: '/compare', state: { request: customRequest } }]}>
        <Routes>
          <Route path="/compare" element={<ComparePage />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('compare-left-avg-turnaround')).toHaveTextContent('5.75')
      expect(screen.getByTestId('compare-right-avg-turnaround')).toHaveTextContent('5.25')
    })

    expect(screen.getByTestId('compare-left-algorithm')).toHaveAttribute('data-value', 'fcfs')
    expect(screen.getByTestId('compare-right-algorithm')).toHaveAttribute('data-value', 'srtf')
    expect(screen.getByRole('link', { name: /back to simulator/i })).toHaveAttribute('href', '/')
  })

  it('shares Compact / Expanded mode across both timeline charts', async () => {
    const user = userEvent.setup()
    render(<ComparePage initialRequest={SRTF_FIXTURE.request} />)

    await waitFor(() => {
      expect(screen.getAllByTestId('timeline-chart')).toHaveLength(2)
    })

    for (const chart of screen.getAllByTestId('timeline-chart')) {
      expect(chart).toHaveAttribute('data-mode', 'compact')
    }

    await user.click(screen.getByRole('button', { name: 'Expanded' }))

    for (const chart of screen.getAllByTestId('timeline-chart')) {
      expect(chart).toHaveAttribute('data-mode', 'expanded')
    }
  })

  it('highlights the winning side with a -0.50 delta badge for SRTF vs FCFS', async () => {
    render(<ComparePage initialRequest={SRTF_FIXTURE.request} />)

    await waitFor(() => {
      expect(screen.getByTestId('compare-left-turnaround-delta')).toHaveTextContent('-0.50')
      expect(screen.getByTestId('compare-left-waiting-delta')).toHaveTextContent('-0.50')
    })

    expect(screen.getByTestId('compare-left-turnaround-card')).toHaveClass('border-ink')
    expect(screen.getByTestId('compare-left-waiting-card')).toHaveClass('border-ink')
    expect(screen.queryByTestId('compare-right-turnaround-delta')).not.toBeInTheDocument()
    expect(screen.queryByTestId('compare-right-waiting-delta')).not.toBeInTheDocument()
  })

  it('cross-highlights matching process rows across both panels on hover', async () => {
    const user = userEvent.setup()
    render(<ComparePage initialRequest={SRTF_FIXTURE.request} />)

    await waitFor(() => {
      expect(screen.getByTestId('compare-left-row-P2')).toBeInTheDocument()
      expect(screen.getByTestId('compare-right-row-P2')).toBeInTheDocument()
    })

    await user.hover(screen.getByTestId('compare-left-row-P2'))

    expect(screen.getByTestId('compare-left-row-P2')).toHaveClass('bg-paper-selected')
    expect(screen.getByTestId('compare-right-row-P2')).toHaveClass('bg-paper-selected')

    await user.unhover(screen.getByTestId('compare-left-row-P2'))

    expect(screen.getByTestId('compare-left-row-P2')).not.toHaveClass('bg-paper-selected')
    expect(screen.getByTestId('compare-right-row-P2')).not.toHaveClass('bg-paper-selected')
  })
})

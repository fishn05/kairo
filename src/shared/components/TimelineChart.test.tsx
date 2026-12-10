// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TimelineBlock } from '../../../shared/contracts/simulation'
import { TimelineChart } from './TimelineChart'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const srtfTimeline: TimelineBlock[] = [
  { processId: null, start: 0, end: 2 },
  { processId: 'P1', start: 2, end: 4 },
  { processId: 'P2', start: 4, end: 6 },
  { processId: 'P1', start: 6, end: 10 },
  { processId: 'P3', start: 10, end: 14 },
  { processId: null, start: 14, end: 16 },
  { processId: 'P4', start: 16, end: 18 },
]

describe('TimelineChart', () => {
  it('keeps the timeline readable on narrow screens with a horizontally scrollable plot', () => {
    render(<TimelineChart timeline={srtfTimeline} />)

    expect(screen.getByTestId('timeline-chart')).toHaveClass('overflow-x-auto')
    expect(screen.getByTestId('timeline-chart-content')).toHaveClass('min-w-[36rem]', 'sm:min-w-0')
  })

  it('scrolls the plot to follow the playhead when the chart overflows', () => {
    const { rerender } = render(
      <TimelineChart timeline={srtfTimeline} playhead={0} maxTime={18} />,
    )
    const viewport = screen.getByTestId('timeline-chart')
    const tracks = screen.getByTestId('timeline-tracks')
    Object.defineProperties(viewport, {
      clientWidth: { configurable: true, value: 240 },
      scrollWidth: { configurable: true, value: 576 },
    })
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 240,
      width: 240,
    } as DOMRect)
    vi.spyOn(tracks, 'getBoundingClientRect').mockReturnValue({
      left: 64,
      right: 464,
      width: 400,
    } as DOMRect)
    const scrollTo = vi.fn()
    Object.defineProperty(viewport, 'scrollTo', { configurable: true, value: scrollTo })

    rerender(<TimelineChart timeline={srtfTimeline} playhead={9} maxTime={18} />)

    expect(scrollTo).toHaveBeenCalledWith({ left: 96, behavior: 'auto' })
  })

  it('renders a single CPU row in compact mode with proportional block widths and explicit Idle intervals', () => {
    render(<TimelineChart timeline={srtfTimeline} mode="compact" />)

    expect(screen.getByTestId('timeline-chart')).toHaveAttribute('data-mode', 'compact')
    expect(screen.getByTestId('timeline-row-cpu')).toBeInTheDocument()
    expect(screen.queryByTestId('timeline-row-P1')).not.toBeInTheDocument()

    const blocks = screen.getAllByTestId('timeline-block')
    expect(blocks).toHaveLength(7)

    // Leading Idle 0-2 (2/18 = 11.111...%)
    expect(blocks[0]).toHaveAttribute('data-process', 'Idle')
    expect(blocks[0].style.left).toBe('0%')
    expect(parseFloat(blocks[0].style.width)).toBeCloseTo((2 / 18) * 100, 3)

    // P1 6-10 (4/18 = 22.222...%, left = 6/18 = 33.333...%)
    expect(blocks[3]).toHaveAttribute('data-process', 'P1')
    expect(parseFloat(blocks[3].style.left)).toBeCloseTo((6 / 18) * 100, 3)
    expect(parseFloat(blocks[3].style.width)).toBeCloseTo((4 / 18) * 100, 3)

    // Mid-run Idle 14-16
    expect(blocks[5]).toHaveAttribute('data-process', 'Idle')
    expect(blocks[5]).toHaveAttribute('data-start', '14')
    expect(blocks[5]).toHaveAttribute('data-end', '16')
  })

  it('renders one row per process plus an Idle row in expanded mode', () => {
    render(<TimelineChart timeline={srtfTimeline} mode="expanded" />)

    expect(screen.getByTestId('timeline-chart')).toHaveAttribute('data-mode', 'expanded')
    expect(screen.getByTestId('timeline-row-P1')).toBeInTheDocument()
    expect(screen.getByTestId('timeline-row-P2')).toBeInTheDocument()
    expect(screen.getByTestId('timeline-row-P3')).toBeInTheDocument()
    expect(screen.getByTestId('timeline-row-P4')).toBeInTheDocument()
    expect(screen.getByTestId('timeline-row-idle')).toBeInTheDocument()
    expect(screen.queryByTestId('timeline-row-cpu')).not.toBeInTheDocument()
  })

  it('positions the playhead marker proportionally in both compact and expanded modes', () => {
    const { rerender } = render(
      <TimelineChart timeline={srtfTimeline} mode="compact" playhead={9} maxTime={18} />,
    )

    const playheadCompact = screen.getByTestId('timeline-playhead')
    expect(playheadCompact).toHaveAttribute('data-time', '9')
    expect(playheadCompact.style.left).toBe('50%')

    rerender(<TimelineChart timeline={srtfTimeline} mode="expanded" playhead={9} maxTime={18} />)
    const playheadExpanded = screen.getByTestId('timeline-playhead')
    expect(playheadExpanded.style.left).toBe('50%')
  })

  it('omits the playhead marker when playhead is null', () => {
    render(<TimelineChart timeline={srtfTimeline} playhead={null} />)
    expect(screen.queryByTestId('timeline-playhead')).not.toBeInTheDocument()
  })

  it('renders empty state when timeline is empty', () => {
    render(<TimelineChart timeline={[]} />)
    expect(screen.getByTestId('timeline-chart-empty')).toBeInTheDocument()
  })

  it('renders every integer second and colored end markers on process ends in both modes', () => {
    const { rerender } = render(<TimelineChart timeline={srtfTimeline} mode="compact" />)

    const scale = screen.getByTestId('timeline-scale')
    for (let s = 0; s <= 18; s++) {
      expect(scale).toHaveTextContent(String(s))
    }

    const compactMarkers = screen.getAllByTestId('timeline-end-marker')
    expect(compactMarkers).toHaveLength(4)
    expect(
      compactMarkers.map((el) => `${el.getAttribute('data-process')}@${el.getAttribute('data-time')}`),
    ).toEqual(['P2@6', 'P1@10', 'P3@14', 'P4@18'])

    rerender(<TimelineChart timeline={srtfTimeline} mode="expanded" />)
    const expandedMarkers = screen.getAllByTestId('timeline-end-marker')
    expect(expandedMarkers).toHaveLength(4)
    expect(
      expandedMarkers.map((el) => `${el.getAttribute('data-process')}@${el.getAttribute('data-time')}`),
    ).toEqual(['P1@10', 'P2@6', 'P3@14', 'P4@18'])
  })

  it('keeps long timelines wide enough to scroll without compressing second ticks', () => {
    const longTimeline: TimelineBlock[] = [{ processId: 'P1', start: 0, end: 30 }]
    const onSeek = vi.fn()
    const { rerender } = render(
      <TimelineChart timeline={longTimeline} mode="compact" onSeek={onSeek} />,
    )

    const scrollRegion = screen.getByRole('region', {
      name: 'Timeline chart, scroll horizontally to view all time values',
    })
    expect(scrollRegion).toHaveClass('overflow-x-auto')
    expect(screen.getByTestId('timeline-chart-content').style.minWidth).toBe('max(100%, 1296px)')
    expect(screen.getByTestId('timeline-scale')).toHaveTextContent('30')
    expect(screen.getAllByRole('button')).toHaveLength(31)

    rerender(<TimelineChart timeline={longTimeline} mode="expanded" onSeek={onSeek} />)
    expect(screen.getByTestId('timeline-chart-content').style.minWidth).toBe('max(100%, 1296px)')
    expect(screen.getByTestId('timeline-scale')).toHaveTextContent('30')
  })

  it('calls onSeek with the tick time when clicking a second tick', () => {
    const onSeek = vi.fn()
    render(<TimelineChart timeline={srtfTimeline} onSeek={onSeek} />)

    fireEvent.click(screen.getByRole('button', { name: '6' }))
    expect(onSeek).toHaveBeenCalledWith(6)
  })

  it('supports keyboard seeking from the timeline tracks', () => {
    const onSeek = vi.fn()
    render(<TimelineChart timeline={srtfTimeline} onSeek={onSeek} playhead={6} />)

    const tracks = screen.getByRole('group', {
      name: 'Timeline tracks; use arrow keys to seek',
    })
    fireEvent.keyDown(tracks, { key: 'ArrowRight' })
    fireEvent.keyDown(tracks, { key: 'Home' })
    fireEvent.keyDown(tracks, { key: 'End' })

    expect(onSeek.mock.calls).toEqual([[7], [0], [18]])
  })

  it('calls onHoverProcess on block hover and highlights matching blocks while dimming others', () => {
    const onHoverProcess = vi.fn()
    render(
      <TimelineChart
        timeline={srtfTimeline}
        highlightedProcessId="P1"
        onHoverProcess={onHoverProcess}
      />,
    )

    const blocks = screen.getAllByTestId('timeline-block')
    expect(blocks[1]).toHaveClass('ring-2')
    expect(blocks[3]).toHaveClass('ring-2')
    expect(blocks[2]).toHaveClass('opacity-35')

    fireEvent.mouseEnter(blocks[2])
    expect(onHoverProcess).toHaveBeenCalledWith('P2')

    fireEvent.mouseLeave(blocks[2])
    expect(onHoverProcess).toHaveBeenCalledWith(null)
  })

  it('renders arrival start markers and waiting intervals in expanded mode', () => {
    render(
      <TimelineChart
        timeline={srtfTimeline}
        mode="expanded"
        arrivals={{ P1: 2, P2: 4, P3: 5, P4: 16 }}
      />,
    )

    const arrivals = screen.getAllByTestId('timeline-arrival-marker')
    expect(
      arrivals.map((el) => `${el.getAttribute('data-process')}@${el.getAttribute('data-time')}`),
    ).toEqual(['P1@2', 'P2@4', 'P3@5', 'P4@16'])

    const waits = screen.getAllByTestId('timeline-wait-block')
    expect(
      waits.map(
        (el) => `${el.getAttribute('data-process')}:${el.getAttribute('data-start')}-${el.getAttribute('data-end')}`,
      ),
    ).toEqual(['P1:4-6', 'P3:5-10'])
  })
})

import { animated, useSpring } from '@react-spring/web'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { Algorithm } from '../../../shared/contracts/simulation'
import { algorithmGroups, algorithms } from '../../features/simulator/workload'

const SHORT_CODES: Record<Algorithm, string> = {
  fcfs: 'FCFS',
  sjf: 'SJF',
  priority: 'PRIO',
  srtf: 'SRTF',
  rr: 'RR',
  'preemptive-priority': 'P-PRIO',
}

const ORDERED_ALGORITHMS: Algorithm[] = algorithmGroups.flatMap((group) => [...group.algorithms])

export interface AlgorithmSelectProps {
  id: string
  labelId?: string
  value: Algorithm
  disabled?: boolean
  invalid?: boolean
  testId?: string
  onChange: (algorithm: Algorithm) => void
}

export function AlgorithmSelect({
  id,
  labelId,
  value,
  disabled = false,
  invalid = false,
  testId,
  onChange,
}: AlgorithmSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, ORDERED_ALGORITHMS.indexOf(value)))
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxId = useId()

  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const menuStyle = useSpring({
    from: { opacity: 0, y: -4 },
    to: { opacity: open ? 1 : 0, y: open ? 0 : -4 },
    config: { duration: 120 },
    immediate: Boolean(prefersReduced),
  })

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function openMenu() {
    if (disabled) return
    setActiveIndex(Math.max(0, ORDERED_ALGORITHMS.indexOf(value)))
    setOpen(true)
  }

  function selectAlgorithm(next: Algorithm) {
    onChange(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else {
        setActiveIndex((current) => (current + 1) % ORDERED_ALGORITHMS.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else {
        setActiveIndex((current) => (current - 1 + ORDERED_ALGORITHMS.length) % ORDERED_ALGORITHMS.length)
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End' && open) {
      event.preventDefault()
      setActiveIndex(ORDERED_ALGORITHMS.length - 1)
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault()
      selectAlgorithm(ORDERED_ALGORITHMS[activeIndex])
    } else if (event.key === 'Tab' && open) {
      setOpen(false)
    }
  }

  const activeAlgorithm = open ? ORDERED_ALGORITHMS[activeIndex] : undefined

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        data-testid={testId}
        data-value={value}
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeAlgorithm ? `${listboxId}-${activeAlgorithm}` : undefined}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex h-10 w-full items-center justify-between gap-2 border px-3 text-left text-[15px] font-bold text-ink transition-colors disabled:opacity-60 ${
          invalid
            ? 'border-accent bg-paper-selected'
            : open
              ? 'border-ink bg-paper-selected'
              : 'border-line bg-paper-field hover:bg-paper-selected'
        }`}
      >
        <span className="truncate">{algorithms[value]}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-180 text-ink' : ''}`}
        />
      </button>

      {open && (
        <animated.div
          style={{
            opacity: menuStyle.opacity,
            transform: menuStyle.y.to((y) => `translateY(${y}px)`),
          }}
          className="absolute left-0 right-0 z-40 mt-1.5 border border-ink bg-paper shadow-[4px_4px_0_0_var(--color-line)]"
        >
            <div
              id={listboxId}
              role="listbox"
              aria-labelledby={labelId}
              className="divide-y divide-line"
            >
              {algorithmGroups.map((group) => {
                const groupLabelId = `${listboxId}-group-${group.preemptive ? 'preemptive' : 'non-preemptive'}`
                return (
                  <div key={group.label} role="group" aria-labelledby={groupLabelId}>
                    <div
                      id={groupLabelId}
                      className={`flex items-center justify-between border-b border-line px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest ${
                        group.preemptive
                          ? 'bg-paper-selected/80 text-ink'
                          : 'bg-paper-field text-muted'
                      }`}
                    >
                      <span>{group.label}</span>
                      <span className="font-normal opacity-75">
                        {group.preemptive ? 'Can interrupt' : 'Run to completion'}
                      </span>
                    </div>
                    <div className="py-1">
                      {group.algorithms.map((alg) => {
                        const optionIndex = ORDERED_ALGORITHMS.indexOf(alg)
                        const isSelected = alg === value
                        const isActive = optionIndex === activeIndex
                        return (
                          <button
                            key={alg}
                            id={`${listboxId}-${alg}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            data-value={alg}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onClick={() => selectAlgorithm(alg)}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                              isSelected
                                ? 'border-l-2 border-l-ink bg-paper-selected pl-2.5 font-bold text-ink'
                                : isActive
                                  ? 'bg-paper-selected/70 text-ink'
                                  : 'text-ink hover:bg-paper-selected/70'
                            }`}
                          >
                            <span className="truncate">{algorithms[alg]}</span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className="border border-line bg-paper-field px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-muted">
                                {SHORT_CODES[alg]}
                              </span>
                              <span className="grid size-4 place-items-center">
                                {isSelected && <Check size={14} aria-hidden="true" className="text-ink" />}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </animated.div>
      )}
    </div>
  )
}

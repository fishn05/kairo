import { useId } from 'react'

const algorithms = [
  {
    name: 'First-Come, First-Served',
    short: 'FCFS',
    rule: 'Dispatch arrived processes in arrival-time order. Lower process number breaks simultaneous-arrival ties.',
  },
  {
    name: 'Shortest Job First',
    short: 'SJF',
    rule: 'At each dispatch, choose the arrived process with the shortest burst. Equal bursts use earlier arrival, then lower process number.',
  },
  {
    name: 'Shortest Remaining Time First',
    short: 'SRTF',
    rule: 'At every time boundary, consider new arrivals before choosing the shortest remaining process. A running process keeps the CPU on an equal remaining-time tie.',
  },
  {
    name: 'Non-preemptive Priority',
    short: 'Priority',
    rule: 'Choose the arrived process with the lowest priority number and let it finish. Equal priorities use earlier arrival, then lower process number.',
  },
  {
    name: 'Round Robin',
    short: 'RR',
    rule: 'Run the front process for at most the time quantum. New arrivals are queued in process-number order before an unfinished process is requeued.',
  },
  {
    name: 'Preemptive Priority',
    short: 'Preemptive Priority',
    rule: 'Choose the ready process with the lowest priority number. A strictly lower priority preempts the running process; an equal priority does not.',
  },
] as const

export function LearnPage() {
  const id = useId()

  return (
    <main className="font-mono text-ink">
      <header className="border-b border-line pb-4">
        <h1 className="text-3xl leading-none font-bold tracking-tight uppercase sm:text-4xl">
          Learn
        </h1>
        <p className="mt-3 max-w-3xl text-[15px] text-muted">
          Scheduling rules, timing definitions, and the controls used in the simulator.
        </p>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {algorithms.map((algorithm) => (
          <section
            key={algorithm.short}
            aria-labelledby={`${id}-${algorithm.short}`}
            className="border border-line bg-paper p-5"
          >
            <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
              <h2 id={`${id}-${algorithm.short}`} className="text-xl font-bold">
                {algorithm.name}
              </h2>
              <span className="border border-line bg-paper-field px-2.5 py-1 text-[13px] font-bold text-muted">
                {algorithm.short}
              </span>
            </div>
            <p className="mt-3 text-[15px] leading-6 text-muted">{algorithm.rule}</p>
          </section>
        ))}
      </div>

      <section aria-labelledby={`${id}-timing`} className="mt-4 border border-line bg-paper p-5">
        <h2 id={`${id}-timing`} className="text-xl font-bold uppercase">Timing and playback</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="border border-line bg-paper-field p-4">
            <dt className="text-[13px] font-bold uppercase text-muted">Turnaround time</dt>
            <dd className="mt-1 text-[15px]">Completion time - arrival time</dd>
          </div>
          <div className="border border-line bg-paper-field p-4">
            <dt className="text-[13px] font-bold uppercase text-muted">Waiting time</dt>
            <dd className="mt-1 text-[15px]">Turnaround time - burst time</dd>
          </div>
          <div className="border border-line bg-paper-field p-4">
            <dt className="text-[13px] font-bold uppercase text-muted">Response time</dt>
            <dd className="mt-1 text-[15px]">First CPU start - arrival time</dd>
          </div>
          <div className="border border-line bg-paper-field p-4">
            <dt className="text-[13px] font-bold uppercase text-muted">Idle blocks</dt>
            <dd className="mt-1 text-[15px]">Every interval where no process is ready</dd>
          </div>
        </dl>
        <p className="mt-4 text-[15px] leading-6 text-muted">
          Use Step back, Play/Pause, Step forward, or Skip to end to inspect the Gantt trace.
          Switch between Compact and Expanded views, compare algorithms, copy a prompt or chart,
          and export PDF, CSV, or PNG from a completed run.
        </p>
      </section>
    </main>
  )
}

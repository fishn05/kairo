import { useMemo } from 'react'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'

function schedulingDecisions(request: SimulationRequest, response: SimulationResponse) {
  const events = new Map<number, string[]>()
  function add(time: number, message: string) {
    const messages = events.get(time) ?? []
    messages.push(message)
    events.set(time, messages)
  }

  request.processes.forEach((process, index) => add(process.arrivalTime, `P${index + 1} arrives`))
  const completion = new Map(response.results.map(result => [result.processId, result.completionTime]))
  for (const result of response.results) add(result.completionTime, `${result.processId} completes`)

  const started = new Set<string>()
  response.timeline.forEach(({ processId, start, end }, index) => {
    const previous = response.timeline[index - 1]
    if (!processId) {
      add(start, `Idle (${start}–${end})`)
      return
    }
    const outgoing = previous?.processId
    let action = started.has(processId) ? 'resumes' : 'starts'
    if (outgoing === processId) action = 'continues'
    else if (outgoing && previous.end === start && completion.get(outgoing) !== start) {
      action = `preempts ${outgoing}`
    }
    add(start, `${processId} ${action} (${start}–${end})`)
    started.add(processId)
  })
  return [...events].sort(([left], [right]) => left - right)
}

interface DecisionLogProps {
  request: SimulationRequest
  response: SimulationResponse
  currentTime: number
  seek: (time: number) => void
}

export function DecisionLog({ request, response, currentTime, seek }: DecisionLogProps) {
  const entries = useMemo(() => schedulingDecisions(request, response), [request, response])
  return (
    <section aria-label="Scheduling decision log" className="border-t border-line pt-4">
      <h3 className="mb-2 font-bold">Scheduling decision log</h3>
      <ol className="max-h-64 overflow-y-auto border border-line">
        {entries.map(([time, messages], index) => {
          const next = entries[index + 1]
          const active = time <= currentTime && (!next || currentTime < next[0])
          return (
            <li key={time}>
              <button type="button" onClick={() => seek(time)} aria-current={active ? 'time' : undefined}
                className={`flex w-full gap-3 border-b border-line px-3 py-2 text-left text-sm ${active ? 'bg-paper-selected font-bold' : 'bg-paper-field hover:bg-paper'}`}>
                <span className="min-w-14 shrink-0 tabular-nums">t = {time}</span>
                <span>{messages.join(' · ')}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

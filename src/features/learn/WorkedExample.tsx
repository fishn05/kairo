import type { Algorithm } from '../../../shared/contracts/simulation'
import { TimelineChart } from '../../shared/components/TimelineChart'
import { algorithms } from '../simulator/workload'
import { exampleProcesses, exampleQuantum, workedExamples } from './worked-examples'

export function WorkedExample({ algorithm }: { algorithm: Algorithm }) {
  return (
    <div className="space-y-5">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Worked example workload</caption>
        <thead className="border-y border-line bg-paper-selected">
          <tr>
            {['Process', 'Arrival', 'Burst', 'Priority'].map((label) => (
              <th key={label} scope="col" className="px-2 py-2 sm:px-3">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {exampleProcesses.map((process, index) => (
            <tr key={index} className="border-b border-line">
              <th scope="row" className="px-2 py-2 sm:px-3">P{index + 1}</th>
              <td className="px-2 py-2 sm:px-3">{process.arrivalTime}</td>
              <td className="px-2 py-2 sm:px-3">{process.burstTime}</td>
              <td className="px-2 py-2 sm:px-3">{process.priority}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figure aria-label={`${algorithms[algorithm]} worked timeline`}>
        {algorithm === 'rr' && <p className="mb-3 text-sm text-muted">Time quantum of {exampleQuantum} units</p>}
        <TimelineChart timeline={workedExamples[algorithm].timeline} />
      </figure>
    </div>
  )
}

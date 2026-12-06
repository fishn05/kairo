import { Link, useSearchParams } from 'react-router-dom'
import type { Algorithm } from '../../../shared/contracts/simulation'
import { algorithms } from '../simulator/workload'
import { WorkedExample } from './WorkedExample'
import { isExampleAlgorithm } from './worked-examples'

const algorithmIds = Object.keys(algorithms) as Algorithm[]

export function LearnPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selected = searchParams.get('algorithm')
  const algorithm = isExampleAlgorithm(selected) ? selected : 'fcfs'

  return (
    <main className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-bold tracking-tight uppercase sm:text-4xl">Learn</h1>
      <section aria-labelledby="worked-example" className="space-y-5 border border-line bg-paper p-4 sm:p-6">
        <div>
          <h2 id="worked-example" className="text-xl font-bold">Worked example</h2>
          <p className="mt-2 text-sm text-muted">Compare how six algorithms schedule the same four processes.</p>
        </div>
        <label className="block text-sm font-bold">
          Algorithm
          <select
            className="mt-2 block w-full border border-line bg-paper px-2 py-2 font-normal sm:w-auto"
            value={algorithm}
            onChange={(event) => setSearchParams({ algorithm: event.target.value }, { replace: true })}
          >
            {algorithmIds.map((id) => <option key={id} value={id}>{algorithms[id]}</option>)}
          </select>
        </label>
        <WorkedExample algorithm={algorithm} />
      </section>
      <section aria-labelledby="algorithm-articles" className="border border-line bg-paper p-4 sm:p-6">
        <h2 id="algorithm-articles" className="text-xl font-bold">Algorithm articles</h2>
        <ul className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {algorithmIds.map((id) => (
            <li key={id}>
              <Link className="underline underline-offset-4" to={`/learn/${id}?algorithm=${algorithm}`}>
                {algorithms[id]}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { algorithms } from '../simulator/workload'
import { WorkedExample } from './WorkedExample'
import { isExampleAlgorithm, workedExamples } from './worked-examples'

export function AlgorithmArticlePage() {
  const { algorithm } = useParams()
  const [searchParams] = useSearchParams()
  if (!isExampleAlgorithm(algorithm)) return <Navigate to="/learn" replace />

  const example = workedExamples[algorithm]
  const selected = searchParams.get('algorithm')
  const backTo = isExampleAlgorithm(selected) ? `/learn?algorithm=${selected}` : '/learn'

  return (
    <main className="mx-auto max-w-3xl">
      <article className="space-y-6 border border-line bg-paper p-4 sm:p-6">
        <Link to={backTo} className="inline-block border border-line px-3 py-2 text-sm hover:bg-paper-selected">
          Back to Learn
        </Link>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{algorithms[algorithm]}</h1>
        <section>
          <h2 className="text-lg font-bold">Dispatch</h2>
          <p className="mt-1 text-sm leading-relaxed">{example.dispatch}</p>
        </section>
        <section>
          <h2 className="text-lg font-bold">Ties</h2>
          <p className="mt-1 text-sm leading-relaxed">{example.ties}</p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Worked example</h2>
          <p className="text-sm leading-relaxed">{example.walkthrough}</p>
          <WorkedExample algorithm={algorithm} />
        </section>
      </article>
    </main>
  )
}

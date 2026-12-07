import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { processColor } from '../../shared/process-colors'
import { examples, workload } from './examples'

type Example = typeof examples[number]
const column = 'mx-auto max-w-[800px] text-ink'
const title = 'text-3xl font-bold leading-tight tracking-tight sm:text-[44px]'
const subtitle = 'mb-2 text-xl font-bold'
const button = 'manual-btn inline-block px-3 py-1.5 text-sm'
const section = 'mt-6 border-t border-line pt-5'

function Timeline({ example }: { example: Example }) {
  const total = example.slices[example.slices.length - 1][1]
  return <figure className="min-w-0">
    <figcaption className="mb-2 flex justify-between gap-2 text-xs"><strong>CPU timeline</strong><span>Time in units</span></figcaption>
    <div className="relative mx-2 flex pb-6">
      <span aria-hidden="true" className="absolute bottom-0 left-0 text-xs">0</span>
      {example.slices.map(([id, end], index) => {
        const start = index ? example.slices[index - 1][1] : 0
        const label = 'P' + id
        return <div key={end} className="relative border-r border-paper py-2 text-center text-[10px] font-bold sm:text-xs"
          style={{ width: ((end - start) / total * 100) + '%', backgroundColor: processColor(label) }}>
          <span aria-hidden="true">{label}</span><span className="sr-only">{label} {start}–{end}</span>
          <span aria-hidden="true" className="absolute top-full right-0 mt-1 translate-x-1/2 text-[10px] font-normal">{end}</span>
        </div>
      })}
    </div>
  </figure>
}

function WorkedExample({ example, onSelect }: { example: Example; onSelect?: (slug: string) => void }) {
  return <section className="mt-5 border border-line bg-paper-field p-4 sm:p-5">
    <h2 className={subtitle}>Worked example</h2>
    <p className="mb-4 text-sm">{onSelect ? 'Choose an algorithm to see how it schedules the same four processes.' : 'Follow the four processes from arrival to completion.'}</p>
    <div className="grid items-center gap-5 sm:grid-cols-[2fr_3fr]">
      <div className="border border-line bg-paper px-2 py-1">
        <table aria-label="Worked workload" className="w-full text-left text-xs">
          <thead><tr>{['Process','Arrival','Burst','Priority'].map(label => <th className="py-2" key={label}>{label}</th>)}</tr></thead>
          <tbody>{workload.map(p => <tr key={p.id} className="border-t border-line">
            <th scope="row" className="py-1.5"><span className="mr-1 inline-block size-2" style={{backgroundColor: processColor(p.id)}}/>{p.id}</th>
            <td>{p.arrival}</td><td>{p.burst}</td><td>{p.priority}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="min-w-0 space-y-4">
        {onSelect && <select aria-label="Scheduling algorithm" className="w-full border border-line bg-paper p-2 text-sm font-bold"
          value={example.slug} onChange={event => onSelect(event.target.value)}>
          {examples.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select>}
        <Timeline example={example}/>
        {onSelect && <p className="border-t border-line pt-2 text-xs">{example.explanation}</p>}
      </div>
    </div>
  </section>
}

export function LearnOverview() {
  const [slug, setSlug] = useState('fcfs')
  const selected = examples.find(item => item.slug === slug) ?? examples[0]
  return <main className={column + ' py-6'}>
    <h1 className={title}>How CPU scheduling works</h1>
    <p className="mt-2">Compare how each algorithm schedules the same workload, then read the articles to see why their timelines differ.</p>
    <p className="mt-4 text-sm">A process becomes ready at its arrival time. Its burst is the amount of CPU time it needs to finish. When no process is ready, the CPU stays idle until the next arrival.</p>
    <WorkedExample example={selected} onSelect={setSlug}/>
    <nav aria-label="Algorithm articles" className="mt-6">
      <h2 className={subtitle}>Algorithm articles</h2>
      {examples.map(item => <div key={item.slug} className="flex items-center justify-between gap-4 border-t border-line py-4">
        <div><h3 className="font-bold">{item.name}</h3><p className="mt-1 text-sm">{item.summary}</p></div>
        <Link aria-label={'Read article: ' + item.name} className={button + ' shrink-0'} to={'/learn/' + item.slug}>Read article</Link>
      </div>)}
    </nav>
  </main>
}

export function LearnArticle() {
  const { slug } = useParams()
  const example = examples.find(item => item.slug === slug)
  if (!example) return <Navigate to="/learn" replace />
  return <main className={column}>
    <Link to="/learn" className={button}>← Back</Link>
    <article>
      <h1 className={title + ' mt-3'}>{example.name.replace(/ \([A-Z]+\)$/, '')}</h1>
      <p className="mt-2">{example.summary}</p>
      <section className={section}><h2 className={subtitle}>How it works</h2><p>{example.rule}</p></section>
      <WorkedExample example={example}/>
      <section className={section}><h2 className={subtitle}>Walk through the schedule</h2><p>{example.explanation}</p></section>
      <section className={section}><h2 className={subtitle}>What to watch for</h2><p>{example.watch}</p></section>
    </article>
  </main>
}

// Ecranul de start al nivelului Execuție: doar proiectele, joburile lor și cât
// e executat. Fără bani, fără alerte, fără „Proiect nou".
import { useMemo, useState } from 'react'
import type { ProjectWithKpis } from '../data/projects'
import { pct } from '../lib/format'
import { Card, CheckMark, EmptyState, ProgressBar, SegmentedControl } from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { culoriClienti, fundalClient } from '../lib/clienti'

type Filtru = 'active' | 'finalizate'

/** Progresul proiectului fără valori: media joburilor lui. */
const progres = (p: ProjectWithKpis) =>
  p.jobs.length ? p.jobs.reduce((s, j) => s + j.kpis.donePct, 0) / p.jobs.length : 0

export function ProiecteExecutie({
  projects,
  trackerJobs,
  onOpen,
}: {
  projects: ProjectWithKpis[]
  trackerJobs: Set<string>
  onOpen: (sel: Selection) => void
}) {
  const [filtru, setFiltru] = useState<Filtru>('active')
  const ordonate = useMemo(() => projects.slice().sort((a, b) => a.sort_order - b.sort_order), [projects])
  const lista = ordonate.filter((p) => (filtru === 'active' ? p.active : !p.active))
  const culori = useMemo(() => culoriClienti(projects.map((p) => p.client)), [projects])
  const nFin = ordonate.filter((p) => !p.active).length

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-6 md:px-8">
      <PageHeader title="Proiecte" />
      <SegmentedControl
        value={filtru}
        onChange={setFiltru}
        options={[
          { value: 'active', label: 'În lucru' },
          { value: 'finalizate', label: `Finalizate · ${nFin}`, disabled: nFin === 0 },
        ]}
      />
      {lista.length === 0 ? (
        <Card className="mt-4">
          <EmptyState title="Niciun proiect" />
        </Card>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => {
            const inLucru = p.jobs.filter((j) => !j.completed_at)
            const joburi = inLucru.length ? inLucru : p.jobs
            const gata = p.jobs.length - inLucru.length
            const pr = progres(p)
            // jobs.done_pct îl scrie un om; cât e gol peste tot, nu arătăm zerouri
            const cuProgres = pr > 0
            return (
              <Card key={p.id} onClick={() => onOpen({ projectId: p.id })} className={`!p-5 ${fundalClient(culori, p.client)}`}>
                <h3 className="text-card font-semibold text-ink-1">{p.client ? `${p.client} - ${p.name}` : p.name}</h3>
                <p className="mt-0.5 text-sub text-ink-3">
                  {p.jobs.length === 0
                    ? 'niciun job încă'
                    : `${p.jobs.length} ${p.jobs.length === 1 ? 'job' : 'joburi'}${gata ? ` · ${gata} ${gata === 1 ? 'finalizat' : 'finalizate'}` : ''}`}
                </p>
                {joburi.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {joburi.map((j) => (
                      <li key={j.id} className="flex justify-between gap-3 text-row text-ink-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate">{j.name}</span>
                          {trackerJobs.has(j.id) && <CheckMark />}
                        </span>
                        {cuProgres && <span className="shrink-0 tabular-nums text-ink-3">{pct(j.kpis.donePct)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {cuProgres && (
                  <div className="mt-4 flex items-center gap-3">
                    <ProgressBar donePct={pr} className="flex-1" />
                    <span className="w-11 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">{pct(pr)}</span>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

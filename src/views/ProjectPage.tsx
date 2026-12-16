// Pagina unui proiect: numele lui sus, joburile ca file, iar sub ele trackerul
// jobului ales (Sumar · Tracker · Hartă · Grafic de execuție). Nimic altceva.
// Lista de proiecte rămâne în urmă (butonul „Proiecte" te întoarce).
import type { ProjectWithKpis } from '../data/projects'
import { dataRo, pct } from '../lib/format'
import {
  BackLink,
  Card,
  CheckMark,
  EmptyState,
  Pill,
  SegmentedControl,
  type Tone,
} from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { TrackerV2 } from './project/tracker/TrackerV2'

/** Verdictul proiectului — aceeași regulă ca pe cardul din listă. */
function verdict(p: ProjectWithKpis): { label: string; tone: Tone } {
  if (!p.active) return { label: 'Finalizat', tone: 'neutral' }
  if (p.kpis.ev <= 0) return { label: 'Nu a început', tone: 'neutral' }
  if (p.kpis.margin < 0) return { label: 'Pierde bani', tone: 'neg' }
  if (p.kpis.behindDays >= 7 || p.kpis.margin < 0.08 || p.kpis.costVariance < 0)
    return { label: 'De urmărit', tone: 'warn' }
  return { label: 'Conform planului', tone: 'pos' }
}

export function ProjectPageView({
  p,
  sel,
  onSelect,
  onBack,
  trackers = [],
  backLabel = 'Proiecte',
}: {
  p: ProjectWithKpis
  sel: Selection
  onSelect: (sel: Selection) => void
  onBack: () => void
  /** trackerele tuturor proiectelor; aici contează doar ale acestui proiect */
  trackers?: { id: string; project_id: string; job_id: string | null }[]
  backLabel?: string
}) {
  const own = trackers.filter((t) => t.project_id === p.id)
  const trackerOf = (jobId: string) => own.find((t) => t.job_id === jobId)
  // jobul deschis: cel ales, altfel primul cu tracker, altfel primul
  const job =
    p.jobs.find((j) => j.id === sel.jobId) ??
    p.jobs.find((j) => trackerOf(j.id)) ??
    p.jobs[0]
  const tracker = job ? trackerOf(job.id) : undefined
  const v = verdict(p)

  const perioada =
    p.start_date && p.end_date ? `${dataRo(p.start_date)} – ${dataRo(p.end_date)}` : null

  return (
    <div className="mx-auto max-w-[1600px] px-8 py-6 max-sm:px-4">
      <PageHeader
        title={p.client ? `${p.client} - ${p.name}` : p.name}
        back={<BackLink label={backLabel} onClick={onBack} />}
        pill={<Pill tone={v.tone}>{v.label}</Pill>}
      />

      <p className="-mt-3 mb-4 text-row text-ink-3">
        {[perioada, `${pct(p.kpis.donePct)} realizat`].filter(Boolean).join(' · ')}
      </p>

      {job && (
        <div className="mb-5 overflow-x-auto">
          <SegmentedControl
            value={job.id}
            onChange={(jobId) => onSelect({ projectId: p.id, jobId })}
            options={p.jobs.map((j) => ({
              value: j.id,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {j.name}
                  {trackerOf(j.id) && <CheckMark />}
                </span>
              ),
            }))}
          />
        </div>
      )}

      {tracker ? (
        <TrackerV2 key={tracker.id} trackerId={tracker.id} />
      ) : (
        <Card>
          <EmptyState title={job ? `${job.name}: fără tracker încă` : 'Proiectul nu are joburi'} />
        </Card>
      )}
    </div>
  )
}

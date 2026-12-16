// Pagina unui proiect: numele lui sus, joburile ca file, iar sub ele trackerul
// jobului ales (Sumar · Tracker · Hartă · Situații de lucrări). Nimic altceva.
// Lista de proiecte rămâne în urmă (butonul „Proiecte" te întoarce).
import type { ProjectWithKpis } from '../data/projects'
import { dataRo } from '../lib/format'
import {
  BackLink,
  Card,
  CheckMark,
  EmptyState,
  SegmentedControl,
} from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { TrackerV2 } from './project/tracker/TrackerV2'
import { TrackerFundatii } from './project/fundatii/TrackerFundatii'
import { hoursOf, useLabourHours } from '../data/labour'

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
  trackers?: { id: string; project_id: string; job_id: string | null; kind: string }[]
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
  // orele din Pontaj: ale jobului; la un proiect cu un singur job, tot proiectul
  // (multe pontaje nu au jobul completat)
  const { hours } = useLabourHours()
  const ore = !job ? null : p.jobs.length === 1 ? hoursOf(hours, p.id).total : (hours.byJob[job.id] ?? null)

  const perioada =
    p.start_date && p.end_date ? `${dataRo(p.start_date)} – ${dataRo(p.end_date)}` : null

  return (
    <div className="mx-auto max-w-[1600px] px-8 py-6 max-sm:px-4">
      <PageHeader
        title={p.client ? `${p.client} - ${p.name}` : p.name}
        back={<BackLink label={backLabel} onClick={onBack} />}
      />

      {perioada && <p className="-mt-3 mb-4 text-row text-ink-3">{perioada}</p>}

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

      {tracker?.kind === 'fundatii' ? (
        <TrackerFundatii key={tracker.id} trackerId={tracker.id} hours={ore} />
      ) : tracker ? (
        <TrackerV2 key={tracker.id} trackerId={tracker.id} />
      ) : (
        <Card>
          <EmptyState title={job ? `${job.name}: fără tracker încă` : 'Proiectul nu are joburi'} />
        </Card>
      )}
    </div>
  )
}

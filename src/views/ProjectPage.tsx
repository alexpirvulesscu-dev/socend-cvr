// Pagina unui proiect: numele lui sus, joburile ca file, iar sub ele trackerul
// jobului ales (Sumar · Tracker · Hartă · Situații de lucrări). Lângă joburi,
// lista de remedieri a proiectului; în colțul de sus, butonul discret care îl
// trece la Finalizate. Lista de proiecte rămâne în urmă (butonul „Proiecte").
import { useEffect, useMemo, useState } from 'react'
import type { EntityPatch, ProjectWithKpis } from '../data/projects'
import { setProjectActive } from '../data/mutations'
import { makeSave } from '../data/save'
import { openCount, useSnags } from '../data/snags'
import { dataRo } from '../lib/format'
import {
  BackLink,
  Card,
  CheckMark,
  EmptyState,
  NeutralPill,
  SegmentedControl,
} from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { TrackerV2 } from './project/tracker/TrackerV2'
import { TrackerFundatii } from './project/fundatii/TrackerFundatii'
import { TrackerPozitii } from './project/pozitii/TrackerPozitii'
import { TrackerZone } from './project/zone/TrackerZone'
import { hoursOf, useLabourHours } from '../data/labour'
import { Remedieri } from './project/Remedieri'

/** Trece proiectul la Finalizate (sau înapoi). Discret, cu confirmare în doi pași. */
function Finalizare({ active, onSet }: { active: boolean; onSet: (active: boolean) => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  const press = () => {
    if (!armed) return setArmed(true)
    setArmed(false)
    onSet(!active)
  }
  return (
    <button
      type="button"
      onClick={press}
      className={`rounded-btn px-3 py-1.5 text-row font-semibold transition-colors duration-[120ms] ease-std ${
        armed ? 'bg-pos-bg text-pos-pill' : 'text-ink-3 hover:bg-paper-1 hover:text-ink-1'
      }`}
    >
      {armed ? 'Sigur? Apasă din nou' : active ? 'Marchează finalizat' : 'Redeschide'}
    </button>
  )
}

export function ProjectPageView({
  p,
  sel,
  onSelect,
  onBack,
  patchEntity,
  trackers = [],
  backLabel = 'Proiecte',
}: {
  p: ProjectWithKpis
  sel: Selection
  onSelect: (sel: Selection) => void
  onBack: () => void
  patchEntity: (patch: EntityPatch) => void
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
  // orele de pe tot proiectul: aproape toate pontajele stau pe proiect, nu pe job
  const ore = job ? hoursOf(hours, p.id).total : null

  const save = useMemo(() => makeSave(patchEntity), [patchEntity])
  const setActive = (active: boolean) =>
    save(
      { kind: 'project', id: p.id, patch: { active } },
      { kind: 'project', id: p.id, patch: { active: p.active } },
      () => setProjectActive(p.id, active),
    )
  // lista de remedieri: încărcată mereu, pentru numărul de pe buton
  const snags = useSnags(p.id)
  const deschise = openCount(snags.items)
  const [remedieri, setRemedieri] = useState(false)

  const perioada =
    p.start_date && p.end_date ? `${dataRo(p.start_date)} – ${dataRo(p.end_date)}` : null

  return (
    <div className="mx-auto max-w-[1600px] px-8 py-6 max-sm:px-4">
      <PageHeader
        title={p.client ? `${p.client} - ${p.name}` : p.name}
        back={<BackLink label={backLabel} onClick={onBack} />}
        pill={p.active ? undefined : <NeutralPill>Finalizat</NeutralPill>}
        action={<Finalizare active={p.active} onSet={setActive} />}
      />

      {perioada && <p className="-mt-3 mb-4 text-row text-ink-3">{perioada}</p>}

      <div className="mb-5 flex items-center gap-2 overflow-x-auto">
        {job && (
          <SegmentedControl
            value={remedieri ? '' : job.id}
            onChange={(jobId) => {
              setRemedieri(false)
              onSelect({ projectId: p.id, jobId })
            }}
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
        )}
        <div className="inline-flex shrink-0 rounded-[11px] bg-segment p-[3px]">
          <button
            type="button"
            onClick={() => setRemedieri((x) => !x)}
            aria-pressed={remedieri}
            className={`rounded-chip px-3 py-1.5 text-row font-semibold whitespace-nowrap transition-colors duration-[120ms] ease-std ${
              remedieri ? 'bg-paper-0 text-ink-1 shadow-seg' : 'text-ink-3 hover:text-ink-1'
            }`}
          >
            Listă de remedieri{deschise > 0 ? ` · ${deschise}` : ''}
          </button>
        </div>
      </div>

      {remedieri ? (
        <Remedieri {...snags} />
      ) : tracker?.kind === 'fundatii' ? (
        <TrackerFundatii key={tracker.id} trackerId={tracker.id} hours={ore} />
      ) : tracker?.kind === 'pozitii' ? (
        <TrackerPozitii key={tracker.id} trackerId={tracker.id} hours={ore} />
      ) : tracker?.kind === 'zone' ? (
        <TrackerZone key={tracker.id} trackerId={tracker.id} hours={ore} />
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

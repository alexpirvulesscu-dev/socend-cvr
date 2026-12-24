// Pagina unui proiect: numele lui sus, joburile în lucru ca file, iar sub ele
// trackerul jobului ales (Sumar · Tracker · Hartă · Situații de lucrări · Listă
// de remedieri) și, în dreapta filelor, butonul discret care finalizează jobul.
// Jobul finalizat dispare din file și trece la „Finalizate". Când toate joburile
// sunt finalizate, proiectul trece și el la Finalizate. Lângă joburi: „+ Job".
import { useEffect, useMemo, useState } from 'react'
import type { EntityPatch, JobWithKpis, ProjectWithKpis } from '../data/projects'
import { addProjectJob, setJobCompleted, setProjectActive } from '../data/mutations'
import { makeSave } from '../data/save'
import { openCount, useSnags } from '../data/snags'
import { dataRo, lei, toNum } from '../lib/format'
import { toast } from '../components/Toast'
import {
  BackLink,
  Card,
  CheckMark,
  EmptyState,
  GhostButton,
  Modal,
  NeutralPill,
  Pill,
  PrimaryButton,
  SegmentedControl,
} from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { TrackerV2 } from './project/tracker/TrackerV2'
import { TrackerFundatii } from './project/fundatii/TrackerFundatii'
import { TrackerPozitii } from './project/pozitii/TrackerPozitii'
import { TrackerZone } from './project/zone/TrackerZone'
import { TrackerGalerie } from './project/galerie/TrackerGalerie'
import { FileRow, file, remTab, type JobExtras } from './project/comun/JobFile'
import { useComplet } from '../lib/nivel'
import { useOferte } from '../data/oferte'
import { OferteJob } from './Oferte'
import { manoperaProiect, useLabourHours } from '../data/labour'
import { Remedieri } from './project/Remedieri'
import { Editare } from './project/Editare'
import { useContracteProiect } from '../data/comercial'
import { SIGNED_LABEL, docScurt } from '../domain/comercial'

/** Finalizează jobul (sau îl redeschide). Discret, cu confirmare în doi pași. */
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
      className={`shrink-0 rounded-btn px-3 py-1.5 text-row font-semibold whitespace-nowrap transition-colors duration-[120ms] ease-std ${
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
  onJobAdded,
  trackers = [],
  backLabel = 'Proiecte',
  canEdit = false,
  clienti = [],
  onSituatii,
  onComercial,
}: {
  p: ProjectWithKpis
  sel: Selection
  onSelect: (sel: Selection) => void
  onBack: () => void
  patchEntity: (patch: EntityPatch) => void
  /** deschide un job în „Situații de lucrări" */
  onSituatii?: (jobId: string) => void
  /** deschide documentele proiectului în Comercial; doar pentru conturile cu acces acolo */
  onComercial?: () => void
  /** după un job nou: recitește proiectele și deschide jobul */
  onJobAdded: (jobId: string) => void
  /** trackerele tuturor proiectelor; aici contează doar ale acestui proiect */
  trackers?: { id: string; project_id: string; job_id: string | null; kind: string }[]
  backLabel?: string
  /** butonul „Editează" (doar contul lui Alex) */
  canEdit?: boolean
  /** clienții deja folosiți, ca sugestii în „Editează" */
  clienti?: string[]
}) {
  const complet = useComplet()
  const oferte = useOferte(complet)
  const contracte = useContracteProiect(p.id, !!onComercial)
  const own = trackers.filter((t) => t.project_id === p.id)
  const trackerOf = (jobId: string) => own.find((t) => t.job_id === jobId)
  const inLucru = p.jobs.filter((j) => !j.completed_at)
  const finalizate = p.jobs.filter((j) => j.completed_at)
  // jobul deschis: cel ales, altfel primul cu tracker, altfel primul (doar cele în lucru)
  const job =
    inLucru.find((j) => j.id === sel.jobId) ?? inLucru.find((j) => trackerOf(j.id)) ?? inLucru[0]
  const tracker = job ? trackerOf(job.id) : undefined
  const [arhiva, setArhiva] = useState(false)
  const veziArhiva = arhiva || (!job && finalizate.length > 0)
  // orele de pe tot proiectul: aproape toate pontajele stau pe proiect, nu pe job
  const { hours } = useLabourHours()
  const ore = job && complet ? (manoperaProiect(p, hours)[job.id] ?? null) : null

  const save = useMemo(() => makeSave(patchEntity), [patchEntity])
  const setActive = (active: boolean) =>
    save(
      { kind: 'project', id: p.id, patch: { active } },
      { kind: 'project', id: p.id, patch: { active: p.active } },
      () => setProjectActive(p.id, active),
    )
  /** Finalizează sau redeschide un job; proiectul urmează joburile. */
  function setJobDone(j: JobWithKpis, done: boolean) {
    const at = done ? new Date().toISOString() : null
    save(
      { kind: 'job', id: j.id, patch: { completed_at: at } },
      { kind: 'job', id: j.id, patch: { completed_at: j.completed_at } },
      () => setJobCompleted(j.id, at),
    )
    const rest = p.jobs.filter((x) => x.id !== j.id && !x.completed_at).length
    if (done && rest === 0 && p.active) setActive(false)
    if (!done && !p.active) setActive(true)
    if (!done) {
      setArhiva(false)
      onSelect({ projectId: p.id, jobId: j.id })
    }
  }

  const snags = useSnags(p.id, job?.id ?? null)
  const [jobNou, setJobNou] = useState(false)
  const [editez, setEditez] = useState(false)
  // după „Editează": trackerul se recitește (subcontractorul, numele jobului)
  const [rev, setRev] = useState(0)
  const x: JobExtras | null = job
    ? {
        remedieri: <Remedieri {...snags} readOnly={!complet} />,
        deschise: openCount(snags.items),
        finalizare: complet ? <Finalizare key={job.id} active onSet={() => setJobDone(job, true)} /> : undefined,
        oferte: complet ? (vechi) => (
          <OferteJob projectId={p.id} jobId={job.id} items={oferte.items} error={oferte.error} reload={() => void oferte.reload()} vechi={vechi} />
        ) : undefined,
        spreSituatii: complet && onSituatii ? () => onSituatii(job.id) : undefined,
        faraBani: !complet,
      }
    : null

  const perioada =
    p.start_date && p.end_date ? `${dataRo(p.start_date)} – ${dataRo(p.end_date)}` : null

  return (
    <div className="mx-auto max-w-[1600px] px-8 py-6 max-sm:px-4">
      <PageHeader
        title={p.client ? `${p.client} - ${p.name}` : p.name}
        back={<BackLink label={backLabel} onClick={onBack} />}
        pill={
          <>
            {!p.active && <NeutralPill>Finalizat</NeutralPill>}
            {!complet && <NeutralPill>Doar vizualizare</NeutralPill>}
          </>
        }
        action={canEdit ? <GhostButton onClick={() => setEditez(true)}>Editează</GhostButton> : undefined}
      />

      {editez && (
        <Editare
          p={p}
          job={veziArhiva ? undefined : job}
          cuProcent={!['fundatii', 'pozitii', 'galerie'].includes(tracker?.kind ?? '')}
          clienti={clienti}
          patchEntity={patchEntity}
          onClose={() => setEditez(false)}
          onSaved={() => {
            setEditez(false)
            setRev((r) => r + 1)
          }}
        />
      )}

      {perioada && <p className="-mt-3 mb-4 text-row text-ink-3">{perioada}</p>}

      {onComercial && contracte.length > 0 && (
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-1.5">
          {contracte.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={onComercial}
              title={[d.partener, d.title].filter(Boolean).join(' · ') || undefined}
              className="rounded-full transition-transform duration-[120ms] ease-std hover:brightness-95 active:scale-[0.97]"
            >
              <Pill tone={d.signed === 'semnat' ? 'pos' : 'neg'}>
                {docScurt(d)} · {SIGNED_LABEL[d.signed]}
              </Pill>
            </button>
          ))}
        </div>
      )}

      <div className="mb-5 flex items-center gap-2 overflow-x-auto">
        {(job || finalizate.length > 0) && (
          <SegmentedControl
            value={veziArhiva ? '__fin' : (job?.id ?? '')}
            onChange={(v) => {
              setArhiva(v === '__fin')
              if (v !== '__fin') onSelect({ projectId: p.id, jobId: v })
            }}
            options={[
              ...inLucru.map((j) => ({
                value: j.id,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    {j.name}
                    {trackerOf(j.id) && <CheckMark />}
                  </span>
                ),
              })),
              ...(finalizate.length ? [{ value: '__fin', label: `Finalizate · ${finalizate.length}` }] : []),
            ]}
          />
        )}
        {complet && (
          <button
            type="button"
            onClick={() => setJobNou(true)}
            className="shrink-0 rounded-btn px-3 py-1.5 text-row font-semibold whitespace-nowrap text-ink-3 transition-colors duration-[120ms] ease-std hover:bg-paper-1 hover:text-ink-1"
          >
            + Job
          </button>
        )}
      </div>

      {jobNou && (
        <JobNou
          projectId={p.id}
          onClose={() => setJobNou(false)}
          onDone={(id) => {
            setJobNou(false)
            setArhiva(false)
            if (!p.active) setActive(true)
            onJobAdded(id)
          }}
        />
      )}

      {veziArhiva ? (
        <JoburiFinalizate jobs={finalizate} onReopen={complet ? (j) => setJobDone(j, false) : undefined} />
      ) : !job || !x ? (
        <Card>
          <EmptyState title="Proiectul nu are joburi" />
        </Card>
      ) : tracker?.kind === 'fundatii' ? (
        <TrackerFundatii key={`${tracker.id}-${rev}`} trackerId={tracker.id} hours={ore} x={x} />
      ) : tracker?.kind === 'pozitii' ? (
        <TrackerPozitii key={`${tracker.id}-${rev}`} trackerId={tracker.id} hours={ore} x={x} />
      ) : tracker?.kind === 'zone' ? (
        <TrackerZone key={`${tracker.id}-${rev}`} trackerId={tracker.id} hours={ore} x={x} sub={job.subcontractor} />
      ) : tracker?.kind === 'galerie' ? (
        <TrackerGalerie key={`${tracker.id}-${rev}`} trackerId={tracker.id} hours={ore} x={x} />
      ) : tracker ? (
        <TrackerV2 key={`${tracker.id}-${rev}`} trackerId={tracker.id} hours={ore} x={x} sub={job.subcontractor} />
      ) : (
        <FaraTracker key={job.id} name={job.name} sub={job.subcontractor} x={x} />
      )}

      {complet && !veziArhiva && <CosturiPnl p={p} />}
    </div>
  )
}

/** Costul real al întregului proiect, din P&L, pe cele șase grupe. Doar nivelul Complet. */
function CosturiPnl({ p }: { p: ProjectWithKpis }) {
  const c = p.pnlCosts
  if (!c) return null
  const rows: [string, number][] = [
    ['Manoperă', c.manopera],
    ['Materiale', c.materiale],
    ['Subcontractori', c.subcontractori],
    ['Combustibil și transport', c.combustibil],
    ['Echipamente și utilaje', c.echipamente],
    ['Cheltuieli generale', c.overheads],
  ]
  return (
    <Card className="mt-4" title="Costuri din P&L · tot proiectul" action={<span className="shrink-0 text-row font-bold tabular-nums text-ink-1">{lei(c.total)}</span>}>
      <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([label, val]) => (
          <div key={label} className="flex items-center justify-between gap-4 border-b border-line-1 py-2 text-row">
            <dt className="text-ink-2">{label}</dt>
            <dd className="shrink-0 tabular-nums text-ink-1">{lei(val)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

/** Job fără tracker: fila Tracker (goală) și lista de remedieri. */
function FaraTracker({ name, sub, x }: { name: string; sub: string | null; x: JobExtras }) {
  const [fila, setFila] = useState<'tracker' | 'remedieri'>('tracker')
  return (
    <div>
      <div className="mb-4 space-y-3">
        {sub && (
          <div className="flex flex-wrap gap-1.5">
            <NeutralPill>Subcontractor {sub}</NeutralPill>
          </div>
        )}
        <FileRow x={x}>
          <SegmentedControl value={fila} onChange={setFila} options={file<'tracker' | 'remedieri'>(x, [{ value: 'tracker', label: 'Tracker' }, remTab(x)])} />
        </FileRow>
      </div>
      {fila === 'remedieri' ? (
        x.remedieri
      ) : (
        <div className="space-y-4">
          <Card>
            <EmptyState title={`${name}: fără tracker încă`} />
          </Card>
          {x.oferte?.()}
        </div>
      )}
    </div>
  )
}

/** Joburile finalizate ale proiectului, cu data și „Redeschide". */
function JoburiFinalizate({ jobs, onReopen }: { jobs: JobWithKpis[]; onReopen?: (j: JobWithKpis) => void }) {
  return (
    <Card title="Joburi finalizate">
      <ul className="divide-y divide-line-1">
        {jobs.map((j) => (
          <li key={j.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-row font-semibold text-ink-1">{j.name}</p>
              <p className="text-sub text-ink-3">
                finalizat {dataRo(new Date(j.completed_at!).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }))}
              </p>
            </div>
            {onReopen && <Finalizare active={false} onSet={() => onReopen(j)} />}
          </li>
        ))}
      </ul>
    </Card>
  )
}

const azi = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' })
const field =
  'mt-1 block h-10 w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row font-normal text-ink-1 hover:border-line-3 focus:border-accent'

/** Job nou: nume, valoare, început și sfârșit. Trackerul se adaugă după. */
function JobNou({ projectId, onClose, onDone }: { projectId: string; onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [start, setStart] = useState(azi())
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = name.trim() && start && end && end >= start
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      onDone(await addProjectJob(projectId, { name: name.trim(), value: toNum(value) || 0, startDate: start, endDate: end }))
    } catch (err) {
      toast(`Nu s-a salvat: ${err instanceof Error ? err.message : ((err as { message?: string })?.message ?? err)}`)
      setBusy(false)
    }
  }
  return (
    <Modal title="Job nou" onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <label className="block text-sub font-semibold text-ink-2">
          Nume job
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
        <label className="block text-sub font-semibold text-ink-2">
          Valoare (lei)
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className={`${field} tabular-nums`} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sub font-semibold text-ink-2">
            Început
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
          </label>
          <label className="block text-sub font-semibold text-ink-2">
            Sfârșit
            <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={field} />
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <GhostButton onClick={onClose}>Renunță</GhostButton>
          <PrimaryButton type="submit" disabled={!ok || busy}>
            {busy ? 'Se salvează…' : 'Adaugă jobul'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  )
}

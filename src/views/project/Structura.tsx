// Structura unui proiect: joburile lui, atât (migrarea 0039 a scos taskurile).
// În stânga lista de joburi, în dreapta cardul de detaliu al jobului selectat.
import { useEffect, useMemo, useState } from 'react'
import type { EntityPatch, JobWithKpis, ProjectWithKpis } from '../../data/projects'
import { addJob, setJobsOrder } from '../../data/mutations'
import type { Save } from '../../data/save'
import { marginColor, scheduleColor } from '../../domain/kpi'
import { compact, dataScurt, num, pct, zile } from '../../lib/format'
import {
  Card,
  EmptyState,
  Pill,
  ProgressBar,
  toneOf,
} from '../../components/ui'
import { toast } from '../../components/Toast'
import { hoursOf, planOfJob, type LabourHours } from '../../data/labour'
import type { Selection } from '../../lib/selection'
import { JobDetail, ProjectDetail } from './Detalii'

// ── Reordonare prin tragere (linia verde de inserție) ────────────────────
function useDragOrder(ids: string[], onCommit: (next: string[]) => void) {
  const [order, setOrder] = useState<string[]>(ids)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const key = ids.join(',')
  useEffect(() => {
    setOrder(ids)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  function drop() {
    if (dragId && overId) {
      setOrder((old) => {
        const next = old.filter((id) => id !== dragId)
        if (overId === '__end__') next.push(dragId)
        else next.splice(next.indexOf(overId), 0, dragId)
        onCommit(next)
        return next
      })
    }
    setDragId(null)
    setOverId(null)
  }

  return { order, dragId, overId, setDragId, setOverId, drop }
}

function InsertLine() {
  return (
    <div className="pointer-events-none absolute -top-px left-0 right-0 z-10 flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-accent" />
      <span className="h-[3px] flex-1 rounded-full bg-accent" />
    </div>
  )
}

const inputCls =
  'w-full rounded-btn border border-line-2 bg-paper-0 px-2.5 py-2 text-row text-ink-1 transition-colors duration-[120ms] ease-std placeholder:text-ink-4 hover:border-line-3 focus:border-accent'

/** Butonul discret din antetul unei secțiuni („+ Job"). */
function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-chip px-2 py-1 text-row font-semibold text-accent-ink transition-colors duration-[120ms] ease-std hover:bg-accent-soft"
    >
      {label}
    </button>
  )
}

// ── Rândurile arborelui ──────────────────────────────────────────────────

function Row({
  selected,
  onClick,
  draggableProps,
  showLine,
  children,
  className = '',
}: {
  selected: boolean
  onClick: () => void
  draggableProps?: React.HTMLAttributes<HTMLDivElement> & { draggable?: boolean }
  showLine?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className="relative" {...draggableProps}>
      {showLine && <InsertLine />}
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onClick()
          }
        }}
        className={`relative cursor-pointer border-b border-line-1 px-5 py-3 transition-colors duration-[120ms] ease-std ${
          selected ? 'bg-accent-soft' : 'hover:bg-paper-1'
        } ${className}`}
      >
        {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
        {children}
      </div>
    </div>
  )
}

function JobRow({ job, onSelect }: { job: JobWithKpis; onSelect: () => void }) {
  const k = job.kpis
  const late = k.behindDays >= 2
  const oreJob = Math.round(planOfJob(job))
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1" onClick={onSelect}>
        <p className="truncate text-row font-semibold text-ink-1">{job.name}</p>
        <p className="truncate text-sub text-ink-3">
          {dataScurt(job.start_date)} – {dataScurt(job.end_date)} · {num(oreJob)} ore
          {late && (
            <span className={scheduleColor(k.behindDays) === 'error' ? 'text-neg' : 'text-warn'}>
              {' '}
              · {zile(k.behindDays)} în urmă
            </span>
          )}
        </p>
      </div>
      <div className="hidden w-[120px] shrink-0 items-center gap-2 sm:flex" onClick={onSelect}>
        <ProgressBar donePct={k.donePct} planPct={k.planPct} className="flex-1" />
        <span className="w-9 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">
          {pct(k.donePct)}
        </span>
      </div>
    </div>
  )
}

// ── Formularele de adăugare ──────────────────────────────────────────────

function AddJobForm({
  p,
  onDone,
}: {
  p: ProjectWithKpis
  onDone: (id?: string) => void
}) {
  const [name, setName] = useState('')
  const [start, setStart] = useState(p.start_date ?? '')
  const [end, setEnd] = useState(p.end_date ?? '')
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!name.trim() || !start || !end) return
    setBusy(true)
    try {
      const id = await addJob(
        p.id,
        { name: name.trim(), startDate: start, endDate: end },
        { manopera: 0, utilaje: 0, materiale: 0, subcontractori: 0, transport: 0, organizare: 0 },
        p.jobs.length + 1
      )
      onDone(id)
    } catch (e) {
      toast(`Jobul nu s-a creat: ${(e as Error).message}`)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 border-b border-line-1 bg-paper-1 px-5 py-4">
      <input
        autoFocus
        className={inputCls}
        placeholder="Numele jobului"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save()
          if (e.key === 'Escape') onDone()
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          type="date"
          className={inputCls}
          value={start}
          onChange={(e) => setStart(e.target.value)}
          aria-label="Început"
        />
        <input
          type="date"
          className={inputCls}
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          aria-label="Sfârșit"
        />
      </div>
      <div className="flex gap-2">
        <button
          disabled={busy || !name.trim() || !start || !end}
          onClick={() => void save()}
          className="rounded-btn bg-accent px-3 py-2 text-row font-semibold text-paper-0 hover:bg-accent-hover disabled:bg-line-2 disabled:text-ink-4"
        >
          Adaugă jobul
        </button>
        <button
          onClick={() => onDone()}
          className="rounded-btn border border-line-3 bg-paper-0 px-3 py-2 text-row font-semibold text-ink-2 hover:bg-paper-1"
        >
          Renunță
        </button>
      </div>
    </div>
  )
}

// ── Arborele ─────────────────────────────────────────────────────────────

function Arbore({
  p,
  sel,
  onSelect,
  onRefetch,
  patchEntity,
}: {
  p: ProjectWithKpis
  sel: Selection
  onSelect: (sel: Selection) => void
  onRefetch: () => void
  patchEntity: (patch: EntityPatch) => void
}) {
  const [addingJob, setAddingJob] = useState(false)

  const byId = useMemo(() => new Map(p.jobs.map((j) => [j.id, j])), [p.jobs])
  const dnd = useDragOrder(
    p.jobs.map((j) => j.id),
    (next) => {
      next.forEach((id, i) => patchEntity({ kind: 'job', id, patch: { sort_order: i + 1 } }))
      void setJobsOrder(next).catch((e: Error) => toast(`Ordinea nu s-a salvat: ${e.message}`))
    }
  )
  const ordered = dnd.order.map((id) => byId.get(id)).filter(Boolean) as JobWithKpis[]

  return (
    <Card className="overflow-hidden !p-0">
      <div className="flex items-center justify-between gap-2 border-b border-line-1 px-5 py-2.5">
        <h2 className="text-th font-semibold uppercase tracking-[0.07em] text-ink-3">
          Joburi ({p.jobs.length})
        </h2>
        <AddButton label="+ Job" onClick={() => setAddingJob((a) => !a)} />
      </div>

      {addingJob && (
        <AddJobForm
          p={p}
          onDone={(id) => {
            setAddingJob(false)
            if (id) {
              onRefetch()
              onSelect({ projectId: p.id, jobId: id })
            }
          }}
        />
      )}

      <div onDragOver={(e) => e.preventDefault()} onDrop={dnd.drop}>
        {ordered.map((j) => (
          <div key={j.id}>
            <Row
              selected={sel.jobId === j.id}
              onClick={() => onSelect({ projectId: p.id, jobId: j.id })}
              showLine={dnd.dragId !== null && dnd.overId === j.id && dnd.dragId !== j.id}
              draggableProps={{
                draggable: true,
                onDragStart: () => dnd.setDragId(j.id),
                onDragOver: (e) => {
                  e.preventDefault()
                  if (dnd.dragId && dnd.dragId !== j.id) dnd.setOverId(j.id)
                },
                onDragEnd: dnd.drop,
                className: `relative ${dnd.dragId === j.id ? 'opacity-40' : ''}`,
              }}
            >
              <JobRow job={j} onSelect={() => onSelect({ projectId: p.id, jobId: j.id })} />
            </Row>
          </div>
        ))}
        {dnd.dragId !== null && (
          <div
            onDragOver={(e) => {
              e.preventDefault()
              dnd.setOverId('__end__')
            }}
            className="relative h-6"
          >
            {dnd.overId === '__end__' && <InsertLine />}
          </div>
        )}
      </div>

      {p.jobs.length === 0 && !addingJob && (
        <EmptyState title="Proiectul nu are încă joburi">
          Un job e o bucată mare de lucrare (un punct termic, un tronson). Apasă „+ Job".
        </EmptyState>
      )}
    </Card>
  )
}

// ── Panoul „Prezentare" ──────────────────────────────────────────────────

export function StructuraProiect({
  p,
  sel,
  onSelect,
  save,
  onRefetch,
  patchEntity,
  hours,
}: {
  p: ProjectWithKpis
  sel: Selection
  onSelect: (sel: Selection) => void
  save: Save
  onRefetch: () => void
  patchEntity: (patch: EntityPatch) => void
  /** orele pontate, pe fiecare nivel (0023) */
  hours: LabourHours
}) {
  const job = sel.jobId ? p.jobs.find((j) => j.id === sel.jobId) : undefined
  const marginTone = p.kpis.ev > 0 ? toneOf(marginColor(p.kpis.margin)) : 'neutral'

  // lista de joburi are lățime fixă, cardul de detaliu ia restul
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[380px_minmax(0,1fr)] xl:grid-cols-[420px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Arbore p={p} sel={sel} onSelect={onSelect} onRefetch={onRefetch} patchEntity={patchEntity} />
        {p.jobs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <Pill tone={marginTone}>Marjă {pct(p.kpis.margin)}</Pill>
            <Pill tone="neutral">{compact(p.kpis.ev)} lei executați</Pill>
            <Pill tone="neutral">{compact(p.kpis.actualCost)} lei cost</Pill>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        {job ? (
          <JobDetail
            p={p}
            job={job}
            save={save}
            onRefetch={onRefetch}
            onSelect={onSelect}
            oreLucrate={hours.byJob[job.id] ?? 0}
          />
        ) : (
          <ProjectDetail
            p={p}
            save={save}
            onRefetch={onRefetch}
            onSelect={onSelect}
            oreLucrate={hoursOf(hours, p.id).total}
          />
        )}
      </div>
    </div>
  )
}

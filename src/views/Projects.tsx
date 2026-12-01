// Ecranul de start al biroului: banii sus, ce e de făcut lângă ei, apoi lista
// de proiecte. Un card pe proiect, cu cifrele care contează dintr-o privire;
// click pe card → intri în proiect (ProjectPage). Nicio coloană de proiecte nu
// te mai urmărește înăuntru: acolo ai joburile, taskurile și livrabilele lui.
import { useMemo, useState } from 'react'
import type { ProjectWithKpis } from '../data/projects'
import { jobTargetInvoiceDate, todayIso } from '../data/projects'
import type { VariationRow } from '../data/variations'
import {
  marginColor,
  marginPointsVsPlan,
  outstandingAgeDays,
  plannedMargin,
  retentionHeld,
  weightedOutstandingAge,
} from '../domain/kpi'
import { buildAlerts, type AlertTab, type AlertTone } from '../domain/alerts'
import { DASH, compact, compactLei, dataRo, num, pct, puncte, zile } from '../lib/format'
import {
  Card,
  EmptyState,
  MarginRail,
  Pill,
  PrimaryButton,
  ProgressBar,
  SegmentedControl,
  StatCard,
  toneOf,
  type Tone,
} from '../components/ui'
import { PageHeader, lunaCurenta } from '../components/Shell'
import type { Selection } from '../lib/selection'

type Filtru = 'active' | 'mici' | 'finalizate'

/** Punctul pătrat din fața alertei — culoarea e verdictul, nu decor. */
const DOT: Record<AlertTone, string> = {
  red: 'bg-neg-fill',
  amber: 'bg-warn-fill',
  blue: 'bg-info-fill',
}

/**
 * Cifra de detaliu dintr-un card cu trei coloane: etichetă → cifră → o notă.
 * Nu e un StatCard (acela e el însuși un card); e o celulă dintr-unul.
 */
function MiniStat({
  label,
  value,
  note,
}: {
  label: string
  value: string
  note: string
}) {
  return (
    <div className="min-w-0">
      <p className="text-sub font-medium text-ink-3">{label}</p>
      <p className="mt-1 text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">
        {value}
      </p>
      <p className="mt-0.5 truncate text-sub text-ink-3">{note}</p>
    </div>
  )
}

/** Verdictul de sus-dreapta al cardului — un singur cuvânt despre sănătatea proiectului. */
function verdict(p: ProjectWithKpis): { label: string; tone: Tone } {
  if (!p.active) return { label: 'Finalizat', tone: 'neutral' }
  if (p.kpis.ev <= 0) return { label: 'Nu a început', tone: 'neutral' }
  if (p.kpis.margin < 0) return { label: 'Pierde bani', tone: 'neg' }
  if (p.kpis.behindDays >= 7 || p.kpis.margin < 0.08 || p.kpis.costVariance < 0)
    return { label: 'De urmărit', tone: 'warn' }
  return { label: 'Conform planului', tone: 'pos' }
}

/** Cel mult două pastile de context, alese în ordinea urgenței. */
function contextPills(p: ProjectWithKpis, pending: VariationRow[]): { text: string; tone: Tone }[] {
  const out: { text: string; tone: Tone }[] = []
  if (p.active && p.kpis.behindDays >= 2) {
    out.push({
      text: `${zile(p.kpis.behindDays)} în urmă`,
      tone: p.kpis.behindDays > 7 ? 'neg' : 'warn',
    })
  }
  if (pending.length === 1) {
    out.push({
      text: `${pending[0].ref} în așteptare · ${pending[0].amount >= 0 ? '+' : ''}${compact(pending[0].amount)} lei`,
      tone: 'warn',
    })
  } else if (pending.length > 1) {
    const sum = pending.reduce((s, v) => s + v.amount, 0)
    out.push({
      text: `${pending.length} variații în așteptare · ${sum >= 0 ? '+' : ''}${compact(sum)} lei`,
      tone: 'warn',
    })
  }
  if (out.length < 2 && p.kpis.wip > 0) {
    out.push({ text: `${compact(p.kpis.wip)} lei construiți și neprobați`, tone: 'neutral' })
  }
  if (out.length < 2 && p.kpis.billing.facturat > p.kpis.billing.incasat) {
    out.push({
      text: `${compact(p.kpis.billing.facturat - p.kpis.billing.incasat)} lei de încasat`,
      tone: 'neutral',
    })
  }
  return out.slice(0, 2)
}

function Numar({ label, value, tone = 'neutral' }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <p className="text-meta font-medium uppercase tracking-[0.07em] text-ink-3">{label}</p>
      <p
        className={`mt-0.5 truncate text-row font-bold tabular-nums ${
          tone === 'pos'
            ? 'text-pos'
            : tone === 'warn'
              ? 'text-warn'
              : tone === 'neg'
                ? 'text-neg'
                : 'text-ink-1'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

function ProjectCard({
  p,
  pending,
  onOpen,
}: {
  p: ProjectWithKpis
  pending: VariationRow[]
  onOpen: () => void
}) {
  const k = p.kpis
  const v = verdict(p)
  const pills = contextPills(p, pending)
  const planned = plannedMargin(
    k.ev,
    p.jobs.reduce((s, j) => s + j.kpis.budgetTotal, 0) * k.donePct
  )
  const marginTone = k.ev > 0 ? toneOf(marginColor(k.margin)) : 'neutral'
  const rezultat = k.ev - k.actualCost

  return (
    <Card onClick={onOpen} className="!p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-card font-semibold text-ink-1">{p.name}</h3>
          <p className="mt-0.5 truncate text-sub text-ink-3">
            {[p.client, `${p.jobs.length} ${p.jobs.length === 1 ? 'job' : 'joburi'}`]
              .filter(Boolean)
              .join(' · ')}
            {p.end_date ? ` · termen ${dataRo(p.end_date)}` : ''}
          </p>
        </div>
        <Pill tone={v.tone}>{v.label}</Pill>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numar label="Contract" value={`${compact(Number(p.contract_value))} lei`} />
        <Numar label="Executat" value={`${compact(k.ev)} lei`} />
        <Numar label="Cost" value={`${compact(k.actualCost)} lei`} />
        <Numar
          label="Rezultat"
          value={`${rezultat >= 0 ? '+' : ''}${compact(rezultat)} lei`}
          tone={k.ev > 0 ? (rezultat >= 0 ? 'pos' : 'neg') : 'neutral'}
        />
      </div>

      <div className="mt-4 flex items-center gap-3">
        <ProgressBar donePct={k.donePct} planPct={k.planPct} className="flex-1" />
        <span className="w-11 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">
          {pct(k.donePct)}
        </span>
      </div>

      {k.ev > 0 && (
        <p className="mt-2 text-row text-ink-3">
          <span
            className={`font-bold ${
              marginTone === 'pos' ? 'text-pos' : marginTone === 'warn' ? 'text-warn' : 'text-neg'
            }`}
          >
            {pct(k.margin)} marjă
          </span>
          {planned !== null && <> · plan {pct(planned)}</>}
        </p>
      )}

      {pills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {pills.map((x) => (
            <Pill key={x.text} tone={x.tone}>
              {x.text}
            </Pill>
          ))}
        </div>
      )}
    </Card>
  )
}

export function ProjectsView({
  projects,
  variations,
  onOpen,
  onNew,
}: {
  projects: ProjectWithKpis[]
  variations: VariationRow[]
  /** deschide un proiect, opțional direct pe o filă anume */
  onOpen: (sel: Selection, tab?: AlertTab) => void
  onNew: () => void
}) {
  const [filtru, setFiltru] = useState<Filtru>('active')
  const [q, setQ] = useState('')
  const today = todayIso()

  const grupe = useMemo(
    () => ({
      active: projects.filter((p) => p.active && !p.is_small),
      mici: projects.filter((p) => p.active && p.is_small),
      finalizate: projects.filter((p) => !p.active),
    }),
    [projects]
  )

  const lista = useMemo(() => {
    const s = q.trim().toLowerCase()
    const base = grupe[filtru]
    if (!s) return base
    return base.filter(
      (p) => p.name.toLowerCase().includes(s) || (p.client ?? '').toLowerCase().includes(s)
    )
  }, [grupe, filtru, q])

  const pendingByProject = useMemo(() => {
    const m = new Map<string, VariationRow[]>()
    for (const v of variations) {
      if (v.status !== 'in_asteptare') continue
      const arr = m.get(v.project_id) ?? []
      arr.push(v)
      m.set(v.project_id, arr)
    }
    return m
  }, [variations])

  // pastilele de portofoliu: contractat, cât mai e de executat, variații nedecise
  const active = grupe.active.concat(grupe.mici)
  const contractat = active.reduce((s, p) => s + Number(p.contract_value), 0)
  const executat = active.reduce((s, p) => s + p.kpis.ev, 0)
  const pendingSum = variations
    .filter((v) => v.status === 'in_asteptare')
    .reduce((s, v) => s + v.amount, 0)

  // ── banii întregului portofoliu: cele trei cifre mari de sus ──
  const cost = active.reduce((s, p) => s + p.kpis.actualCost, 0)
  const marginLei = executat - cost
  const marginPct = executat > 0 ? marginLei / executat : 0
  const budgetTotal = active.reduce(
    (s, p) => s + p.jobs.reduce((js, j) => js + j.kpis.budgetTotal, 0),
    0
  )
  const pointsVsPlan = marginPointsVsPlan(marginPct, plannedMargin(contractat, budgetTotal))
  const certificat = active.reduce((s, p) => s + p.billing.certificat, 0)
  const certifiedPct = contractat > 0 ? certificat / contractat : 0

  // ── banii care circulă: facturat și neîncasat, garanții, următoarea țintă ──
  const facturat = active.reduce((s, p) => s + p.billing.facturat, 0)
  const incasat = active.reduce((s, p) => s + p.billing.incasat, 0)
  const outstanding = Math.max(0, facturat - incasat)
  const avgAge = weightedOutstandingAge(
    active.flatMap((p) =>
      p.jobs.map((j) => {
        const b = j.kpis.billing
        const bill = Array.isArray(j.cvr_job_billing) ? j.cvr_job_billing[0] : j.cvr_job_billing
        return {
          outstanding: Math.max(0, b.facturat - b.incasat),
          ageDays: outstandingAgeDays(bill?.data_facturii ?? null, today),
        }
      })
    )
  )
  const retentions = active.reduce(
    (s, p) => s + retentionHeld(p.billing.facturat, Number(p.retentie_pct)),
    0
  )
  const retentionProjects = active.filter((p) => Number(p.retentie_pct) > 0).length
  const nextInvoice = active
    .flatMap((p) =>
      p.jobs.flatMap((j) => {
        const jobTarget = jobTargetInvoiceDate(j)
        const dinJob =
          jobTarget && jobTarget >= today
            ? [{ date: jobTarget, label: `${j.name} · tot jobul` }]
            : []
        const dinTaskuri = j.tasks
          .filter((t) => t.target_invoice_date && t.target_invoice_date >= today)
          .map((t) => ({ date: t.target_invoice_date!, label: `${t.name} · ${j.name}` }))
        return [...dinJob, ...dinTaskuri]
      })
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0]

  const alerts = useMemo(
    () => buildAlerts(projects, variations, today),
    [projects, variations, today]
  )

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-6 md:px-8">
      <PageHeader
        title="Proiecte"
        pill={lunaCurenta(today)}
        action={<PrimaryButton onClick={onNew}>Proiect nou</PrimaryButton>}
      />

      {/* cele trei cifre mari — cifra e singurul moment de culoare din card */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          hero
          label="Marjă la zi"
          value={compactLei(Math.round(marginLei))}
          tone={executat > 0 ? toneOf(marginColor(marginPct)) : 'neutral'}
          pills={[
            { text: `${pct(marginPct)} din valoare` },
            ...(pointsVsPlan !== null ? [{ text: `${puncte(pointsVsPlan)} față de plan` }] : []),
          ]}
        />
        <StatCard
          hero
          label="Valoare certificată"
          value={compactLei(Math.round(certificat))}
          pills={[{ text: `${pct(certifiedPct)} din contracte` }]}
        />
        <StatCard
          hero
          label="Cost la zi"
          value={compactLei(Math.round(cost))}
          pills={
            pendingSum !== 0
              ? [{ text: `${compactLei(pendingSum)} variații în așteptare`, tone: 'warn' }]
              : [{ text: 'nicio variație în așteptare' }]
          }
        />
      </div>

      {/* ce e de făcut + unde sunt banii */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title="Necesită atenție"
          subtitle={
            alerts.length === 0
              ? 'nimic urgent'
              : `${alerts.length} ${alerts.length === 1 ? 'lucru' : 'lucruri'} săptămâna asta`
          }
        >
          {alerts.length === 0 ? (
            <EmptyState title="Nimic urgent">
              Niciun proiect nu pierde bani, nicio variație nu așteaptă și nicio țintă de facturare
              nu e depășită.
            </EmptyState>
          ) : (
            <div className="-mx-5">
              {alerts.map((a, i) => (
                <div
                  key={i}
                  className="flex gap-2.5 border-b border-line-1 px-5 py-3 last:border-b-0"
                >
                  <span
                    aria-hidden
                    className={`mt-[5px] h-[7px] w-[7px] shrink-0 rounded-[2px] ${DOT[a.tone]}`}
                  />
                  <div className="min-w-0">
                    <p className="text-row leading-snug text-ink-2">{a.text}</p>
                    <button
                      onClick={() => onOpen(a.sel, a.tab)}
                      className="mt-1 rounded-chip text-row font-semibold text-accent-ink transition-colors duration-[120ms] ease-std hover:text-accent-hover hover:underline"
                    >
                      {a.action}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Bani și situații"
          subtitle="Ce e facturat și neîncasat, ce e reținut și ce urmează"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <MiniStat
              label="Facturat, neîncasat"
              value={compact(outstanding)}
              note={avgAge !== null ? `în medie de ${zile(avgAge)}` : 'fără date de facturare'}
            />
            <MiniStat
              label="Garanții reținute"
              value={compact(retentions)}
              note={
                retentionProjects > 0
                  ? `pe ${retentionProjects} ${retentionProjects === 1 ? 'proiect' : 'proiecte'}`
                  : 'niciun procent setat'
              }
            />
            <MiniStat
              label="Următoarea facturare"
              value={nextInvoice ? dataRo(nextInvoice.date) : DASH}
              note={nextInvoice ? nextInvoice.label : 'nicio țintă planificată'}
            />
          </div>
        </Card>
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={filtru}
          onChange={setFiltru}
          options={[
            { value: 'active', label: `Active · ${grupe.active.length}` },
            { value: 'mici', label: `Mici · ${grupe.mici.length}` },
            { value: 'finalizate', label: `Finalizate · ${grupe.finalizate.length}` },
          ]}
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Caută proiect sau client…"
          aria-label="Caută proiect"
          className="h-10 w-full max-w-xs rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 transition-colors duration-[120ms] ease-std placeholder:text-ink-4 hover:border-line-3 focus:border-accent"
        />
      </div>

      <div className="mb-5 flex flex-wrap gap-1.5">
        <Pill tone="neutral">Contractat {compact(contractat)} lei</Pill>
        <Pill tone="neutral">Rămas de executat {compact(contractat - executat)} lei</Pill>
        {pendingSum !== 0 && (
          <Pill tone="warn">
            Variații în așteptare {pendingSum >= 0 ? '+' : ''}
            {compact(pendingSum)} lei
          </Pill>
        )}
      </div>

      {lista.length === 0 ? (
        <Card>
          <EmptyState
            title={q ? 'Niciun proiect nu se potrivește' : 'Niciun proiect aici'}
            action={q ? undefined : <PrimaryButton onClick={onNew}>Proiect nou</PrimaryButton>}
          >
            {q
              ? 'Încearcă alt cuvânt din nume sau din numele clientului.'
              : filtru === 'active'
                ? 'Proiectele mari și active apar aici. Începe cu „Proiect nou".'
                : filtru === 'mici'
                  ? 'Proiectele bifate „proiect mic" apar aici, ca să nu încarce lista principală.'
                  : 'Proiectele finalizate ajung aici după ce le închizi din pagina proiectului.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {lista.map((p) => (
            <ProjectCard
              key={p.id}
              p={p}
              pending={pendingByProject.get(p.id) ?? []}
              onOpen={() => onOpen({ projectId: p.id })}
            />
          ))}
        </div>
      )}

      {/* agregatul proiectelor mici: o singură linie, când te uiți la ele */}
      {filtru === 'mici' && grupe.mici.length > 0 && <MiciTotal projects={grupe.mici} />}
    </div>
  )
}

/** „Câți bani fac, la un loc" pentru proiectele mici. */
function MiciTotal({ projects }: { projects: ProjectWithKpis[] }) {
  const value = projects.reduce((s, p) => s + Number(p.contract_value), 0)
  const ev = projects.reduce((s, p) => s + p.kpis.ev, 0)
  const cost = projects.reduce((s, p) => s + p.kpis.actualCost, 0)
  const rezultat = ev - cost
  const margin = ev > 0 ? rezultat / ev : 0
  const scaleMax = Math.max(0.24, margin * 1.2)
  return (
    <Card
      className="mt-4"
      title="Proiectele mici, la un loc"
      subtitle="Cât valorează împreună și cât rămâne din ele"
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Numar label="Valoare" value={`${compact(value)} lei`} />
        <Numar label="Executat" value={`${compact(ev)} lei`} />
        <Numar label="Cost" value={`${compact(cost)} lei`} />
        <Numar
          label="Rezultat"
          value={`${rezultat >= 0 ? '+' : ''}${compact(rezultat)} lei`}
          tone={rezultat >= 0 ? 'pos' : 'neg'}
        />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <MarginRail
          actual={margin}
          scaleMax={scaleMax}
          tone={ev > 0 ? toneOf(marginColor(margin)) : 'neutral'}
          className="flex-1"
        />
        <span className="w-20 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">
          {pct(margin)} marjă
        </span>
      </div>
      <p className="mt-2 text-sub text-ink-3">
        {projects.length} {projects.length === 1 ? 'proiect mic' : 'proiecte mici'} ·{' '}
        {num(projects.reduce((s, p) => s + p.jobs.length, 0))} joburi
      </p>
    </Card>
  )
}

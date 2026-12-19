// Ecranul de start al biroului: banii sus, ce e de făcut lângă ei, apoi
// proiectele. Un card pe proiect, cu joburile lui înăuntru; click pe card →
// intri în proiect (ProjectPage).
import { useMemo, useState } from 'react'
import type { EntityPatch, ProjectWithKpis } from '../data/projects'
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
  CheckMark,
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
import { SortableGrid } from '../components/SortableGrid'
import { setProjectsOrder } from '../data/mutations'
import { culoriClienti, fundalClient } from '../lib/clienti'

type Filtru = 'toate' | 'active' | 'mici' | 'finalizate'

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

/**
 * Cardul unui proiect. Exact forma pe care Alex a cerut-o: clientul și
 * proiectul în titlu („EM Grup - CHE Vidraru"), joburile dedesubt cu procentul
 * fiecăruia, apoi bara proiectului și banii. Nimic altceva.
 */
function ProjectCard({
  p,
  onOpen,
  trackerJobs,
  fundal,
}: {
  p: ProjectWithKpis
  onOpen: () => void
  trackerJobs: Set<string>
  /** fundalul pastel al clientului ('' = alb) */
  fundal: string
}) {
  const k = p.kpis
  // suma valorilor joburilor, aceeași bază ca bara: „0 din 158k lei executat"
  const valoare = k.value
  const titlu = p.client ? `${p.client} - ${p.name}` : p.name
  // joburile finalizate nu mai apar pe card (doar numărul lor), afară de proiectele finalizate
  const gata = p.jobs.filter((j) => j.completed_at).length
  const inLucru = p.jobs.filter((j) => !j.completed_at)
  const lista = inLucru.length ? inLucru : p.jobs

  return (
    <Card onClick={onOpen} className={`!p-5 ${fundal}`}>
      <h3 className="text-card font-semibold text-ink-1">{titlu}</h3>
      <p className="mt-0.5 text-sub text-ink-3">
        {p.jobs.length === 0
          ? 'niciun job încă'
          : `${p.jobs.length} ${p.jobs.length === 1 ? 'job' : 'joburi'}${gata ? ` · ${gata} ${gata === 1 ? 'finalizat' : 'finalizate'}` : ''}`}
      </p>

      {lista.length > 0 && (
        <ul className="mt-3 space-y-1">
          {lista.map((j) => (
            <li key={j.id} className="flex justify-between gap-3 text-row text-ink-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{j.name}</span>
                {trackerJobs.has(j.id) && <CheckMark />}
              </span>
              <span className="shrink-0 tabular-nums text-ink-3">{pct(j.kpis.donePct)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center gap-3">
        <ProgressBar donePct={k.donePct} className="flex-1" />
        <span className="w-11 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">
          {pct(k.donePct)}
        </span>
      </div>

      <p className="mt-0.5 text-sub text-ink-3 tabular-nums">
        {valoare > 0
          ? `${compact(k.ev)} din ${compact(valoare)} lei executat`
          : 'fără valoare încă'}
      </p>
    </Card>
  )
}

export function ProjectsView({
  projects,
  variations,
  onOpen,
  onNew,
  patchEntity,
  trackerJobs,
}: {
  projects: ProjectWithKpis[]
  /** joburile care au tracker: primesc o bifă pe card */
  trackerJobs: Set<string>
  variations: VariationRow[]
  /** ordinea nouă a cardurilor intră în listă fără reîncărcare */
  patchEntity: (p: EntityPatch) => void
  /** deschide un proiect, opțional direct pe o filă anume */
  onOpen: (sel: Selection, tab?: AlertTab) => void
  onNew: () => void
}) {
  const [filtru, setFiltru] = useState<Filtru>('active')
  const [q, setQ] = useState('')
  const today = todayIso()

  // ordinea cardurilor e cea pe care o alegi tu prin tragere (projects.sort_order)
  const ordonate = useMemo(
    () => projects.slice().sort((a, b) => a.sort_order - b.sort_order),
    [projects]
  )
  const grupe = useMemo(
    () => ({
      toate: ordonate,
      active: ordonate.filter((p) => p.active && !p.is_small),
      mici: ordonate.filter((p) => p.active && p.is_small),
      finalizate: ordonate.filter((p) => !p.active),
    }),
    [ordonate]
  )
  const culori = useMemo(() => culoriClienti(projects.map((p) => p.client)), [projects])
  const [eroareOrdine, setEroareOrdine] = useState<string | null>(null)

  /** Ai mutat un card: noua ordine a filei intră pe locurile ei din lista întreagă. */
  function reordoneaza(idsFila: string[]) {
    const toate = ordonate.map((p) => p.id)
    const dinFila = new Set(idsFila)
    let i = 0
    const nou = toate.map((id) => (dinFila.has(id) ? idsFila[i++] : id))
    const vechi = new Map(ordonate.map((p) => [p.id, p.sort_order]))
    nou.forEach((id, k) => {
      if (vechi.get(id) !== k + 1) patchEntity({ kind: 'project', id, patch: { sort_order: k + 1 } })
    })
    setEroareOrdine(null)
    setProjectsOrder(nou).catch(() => {
      // înapoi la ordinea de dinainte
      ordonate.forEach((p) => patchEntity({ kind: 'project', id: p.id, patch: { sort_order: p.sort_order } }))
      setEroareOrdine('Ordinea nu s-a salvat. Încearcă din nou.')
    })
  }

  const lista = useMemo(() => {
    const s = q.trim().toLowerCase()
    const base = grupe[filtru]
    if (!s) return base
    return base.filter(
      (p) => p.name.toLowerCase().includes(s) || (p.client ?? '').toLowerCase().includes(s)
    )
  }, [grupe, filtru, q])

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
        const target = jobTargetInvoiceDate(j)
        return target && target >= today ? [{ date: target, label: j.name }] : []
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
            { value: 'toate', label: `Toate · ${grupe.toate.length}` },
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
              : filtru === 'active' || filtru === 'toate'
                ? 'Proiectele mari și active apar aici. Începe cu „Proiect nou".'
                : filtru === 'mici'
                  ? 'Proiectele bifate „proiect mic" apar aici, ca să nu încarce lista principală.'
                  : 'Proiectele finalizate ajung aici după ce le închizi din pagina proiectului.'}
          </EmptyState>
        </Card>
      ) : (
        <>
          {eroareOrdine && <p className="mb-3 text-row text-neg">{eroareOrdine}</p>}
          <SortableGrid
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
            items={lista}
            getId={(p) => p.id}
            disabled={q.trim() !== ''}
            onReorder={reordoneaza}
            render={(p) => (
              <ProjectCard
                p={p}
                trackerJobs={trackerJobs}
                fundal={fundalClient(culori, p.client)}
                onOpen={() => onOpen({ projectId: p.id })}
              />
            )}
          />
        </>
      )}

      {/* agregatul proiectelor mici: o singură linie, când te uiți la ele */}
      {filtru === 'mici' && grupe.mici.length > 0 && <MiciTotal projects={grupe.mici} />}
    </div>
  )
}

function Numar({ label, value, tone = 'neutral' }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <p className="text-meta font-medium uppercase tracking-[0.07em] text-ink-3">{label}</p>
      <p
        className={`mt-0.5 truncate text-row font-bold tabular-nums ${
          tone === 'pos' ? 'text-pos' : tone === 'neg' ? 'text-neg' : 'text-ink-1'
        }`}
      >
        {value}
      </p>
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

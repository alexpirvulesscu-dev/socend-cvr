// Ecranul de start al biroului: banii sus, ce e de făcut lângă ei, apoi
// proiectele. Un card pe proiect, cu joburile lui înăuntru; click pe card →
// intri în proiect (ProjectPage).
import { useMemo, useState } from 'react'
import type { EntityPatch, ProjectWithKpis } from '../data/projects'
import { todayIso } from '../data/projects'
import { baniProiect, useSituatii, type SitVM } from '../data/situatii'
import { BANI_ZERO, adunaBani, pctProdus, type BaniClient } from '../domain/sitfin'
import type { VariationRow } from '../data/variations'
import { marginColor, marginPointsVsPlan, plannedMargin } from '../domain/kpi'
import { buildAlerts, type AlertTab, type AlertTone } from '../domain/alerts'
import { DASH, compact, compactLei, num, pct, puncte, zile } from '../lib/format'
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
  bani,
  vm,
}: {
  p: ProjectWithKpis
  onOpen: () => void
  trackerJobs: Set<string>
  /** banii proiectului din „Situații de lucrări"; null cât se încarcă */
  bani: BaniClient | null
  vm: SitVM | null
  /** fundalul pastel al clientului ('' = alb) */
  fundal: string
}) {
  // aceeași bază ca în „Situații de lucrări": produs din contract
  const valoare = bani?.contract ?? 0
  const facut = bani ? pctProdus(bani) : 0
  const pctJob = (id: string) => {
    const c = vm?.cifre(id, 'client')
    return c ? pct(pctProdus(c)) : DASH
  }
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
              <span className="shrink-0 tabular-nums text-ink-3">{pctJob(j.id)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center gap-3">
        <ProgressBar donePct={facut} className="flex-1" />
        <span className="w-11 shrink-0 text-right text-row font-bold tabular-nums text-ink-1">
          {bani ? pct(facut) : DASH}
        </span>
      </div>

      <p className="mt-0.5 text-sub text-ink-3 tabular-nums">
        {!bani ? DASH : valoare > 0 ? `${compact(bani.produs)} din ${compact(valoare)} lei produs` : 'fără valoare încă'}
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
  // banii vin din „Situații de lucrări": produs din trackere, semnat, facturat, încasat
  const { vm } = useSituatii(projects)
  const baniDe = useMemo(
    () => (vm ? new Map(projects.map((p) => [p.id, baniProiect(vm, p, today)])) : null),
    [vm, projects, today]
  )
  const tot = baniDe ? adunaBani(active.map((p) => baniDe.get(p.id) ?? BANI_ZERO)) : null
  const arata = (v: number) => (tot ? compact(v) : DASH)
  const contractat = tot?.contract ?? 0
  const executat = tot?.produs ?? 0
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
  const cuGarantie = baniDe ? active.filter((p) => (baniDe.get(p.id)?.garantii ?? 0) > 0).length : 0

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
          value={tot ? compactLei(Math.round(marginLei)) : DASH}
          tone={executat > 0 ? toneOf(marginColor(marginPct)) : 'neutral'}
          pills={[
            { text: `${pct(marginPct)} din valoare` },
            ...(pointsVsPlan !== null ? [{ text: `${puncte(pointsVsPlan)} față de plan` }] : []),
          ]}
        />
        <StatCard
          hero
          label="Produs"
          value={tot ? compactLei(Math.round(executat)) : DASH}
          pills={
            tot
              ? [
                  { text: `${compact(tot.masurat)} măsurat` },
                  ...(tot.wip > 0 ? [{ text: `${compact(tot.wip)} în lucru`, tone: 'warn' as const }] : []),
                ]
              : []
          }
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
          subtitle="Ce e de facturat, ce e facturat și neîncasat, ce e reținut"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <MiniStat
              label="De facturat"
              value={arata(tot?.deFacturat ?? 0)}
              note={tot && tot.deFacturat > 0 ? 'semnat, fără factură' : 'nimic semnat fără factură'}
            />
            <MiniStat
              label="Facturat, neîncasat"
              value={arata(tot?.neincasat ?? 0)}
              note={tot && tot.varsta !== null ? `în medie de ${zile(tot.varsta)}` : 'nicio factură neîncasată'}
            />
            <MiniStat
              label="Garanții reținute"
              value={arata(tot?.garantii ?? 0)}
              note={cuGarantie > 0 ? `pe ${cuGarantie} ${cuGarantie === 1 ? 'proiect' : 'proiecte'}` : 'niciun procent setat'}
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
        <Pill tone="neutral">Contractat {arata(contractat)} lei</Pill>
        <Pill tone="neutral">Rămas de executat {arata(Math.max(0, contractat - executat))} lei</Pill>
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
                bani={baniDe?.get(p.id) ?? null}
                vm={vm}
              />
            )}
          />
        </>
      )}

      {/* agregatul proiectelor mici: o singură linie, când te uiți la ele */}
      {filtru === 'mici' && grupe.mici.length > 0 && baniDe && (
        <MiciTotal projects={grupe.mici} bani={adunaBani(grupe.mici.map((p) => baniDe.get(p.id) ?? BANI_ZERO))} />
      )}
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
function MiciTotal({ projects, bani }: { projects: ProjectWithKpis[]; bani: BaniClient }) {
  const value = bani.contract
  const ev = bani.produs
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
        <Numar label="Produs" value={`${compact(ev)} lei`} />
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

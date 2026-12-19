// Modulul „Situații": toate situațiile de lucrări și banii lor, pe straturi.
//  1. toate proiectele (sau partenerii, sau lista tuturor situațiilor)
//  2. un proiect, cu joburile lui
//  3. un job, cu beneficiarul și subcontractorul față în față
//  4. o situație (fișa din Fise.tsx)
import { useMemo, useState, type ReactNode } from 'react'
import { PageHeader } from '../../components/Shell'
import {
  BackLink,
  Card,
  DangerButton,
  ErrorStrip,
  GhostButton,
  Pill,
  PrimaryButton,
  SegmentedControl,
  Skeleton,
  StatCard,
} from '../../components/ui'
import { toast } from '../../components/Toast'
import { useLabourHours } from '../../data/labour'
import { todayIso, type ProjectWithKpis } from '../../data/projects'
import { mesaj, setGarantie, stergeMiscare, useSituatii, type SitVM } from '../../data/situatii'
import { stareSit, type Cifre, type Side, type Sit } from '../../domain/sitfin'
import { culoriClienti, fundalClient } from '../../lib/clienti'
import { compact, dataRo, num, toNum } from '../../lib/format'
import { Fisa, lei2, parteText, zi, type FisaState } from './Fise'

type View =
  | { t: 'top' }
  | { t: 'proiect'; id: string }
  | { t: 'job'; id: string }
  | { t: 'partener'; party: Side; nume: string }
type Tab = 'proiecte' | 'parteneri' | 'situatii'
type PTab = 'sit' | 'plati' | 'ded'

const nSit = (n: number) => `${n} ${n === 1 ? 'situație' : 'situații'}`
const k = (x: number) => `${compact(x)} lei`
const NIL = <span className="text-ink-4">–</span>
const val = (x: number) => (x ? k(x) : NIL)
const titlu = (p: ProjectWithKpis) => (p.client ? `${p.client} - ${p.name}` : p.name)

const Chev = () => (
  <svg width="7" height="12" viewBox="0 0 7 12" aria-hidden className="shrink-0 text-ink-4">
    <path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** Bara unei părți: măsurat (verde) + în lucru (galben), din contract. */
function Bara({ x }: { x: Cifre }) {
  const d = Math.max(x.contract, x.produs)
  const w = (v: number) => `${d ? Math.min(100, (v / d) * 100).toFixed(1) : 0}%`
  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-track">
      <i className="block bg-accent" style={{ width: w(x.masurat) }} />
      <i className="block bg-warn-fill" style={{ width: w(x.wip) }} />
    </div>
  )
}

/** Rândul mic de sub o sumă: ce mai e de încasat / de plătit și ce e în lucru. */
function Sub({ x, party, wip = false }: { x: Cifre; party: Side; wip?: boolean }) {
  const cl = party === 'client'
  const a =
    x.rest > 0 ? (
      <span>
        {compact(x.rest)} {cl ? 'de încasat' : 'de plătit'}
      </span>
    ) : x.sem > 0 ? (
      <span className="text-pos">{cl ? 'încasat' : 'plătit'}</span>
    ) : null
  const b = wip && x.wip > 0 ? <span className="text-warn">{compact(x.wip)} în lucru</span> : null
  return (
    <span className="mt-0.5 flex min-h-[17px] flex-wrap gap-x-1.5 text-sub text-ink-3 tabular-nums">
      {a}
      {a && b && <span aria-hidden>·</span>}
      {b}
    </span>
  )
}

function Cifra({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sub font-medium text-ink-3">{label}</p>
      <p className="mt-1 text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">{children}</p>
      <div className="mt-0.5 min-h-[17px] text-sub text-ink-3 tabular-nums">{sub}</div>
    </div>
  )
}

const TH = 'text-th font-semibold uppercase tracking-[0.07em] text-ink-3'

export function SituatiiView({ projects }: { projects: ProjectWithKpis[] }) {
  const { vm, error, reload } = useSituatii(projects)
  const { hours } = useLabourHours()
  const [view, setView] = useState<View>({ t: 'top' })
  const [tab, setTab] = useState<Tab>('proiecte')
  const [ptab, setPtab] = useState<PTab>('sit')
  const [fisa, setFisa] = useState<FisaState | null>(null)
  const go = (v: View) => {
    setView(v)
    setPtab('sit')
    window.scrollTo(0, 0)
  }
  const ps = useMemo(() => projects.filter((p) => p.jobs.length > 0), [projects])
  const culori = useMemo(() => culoriClienti(projects.map((p) => p.client)), [projects])

  let body: ReactNode
  if (error && !vm) body = <ErrorStrip message={error} onRetry={() => void reload()} />
  else if (!vm)
    body = (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px] rounded-card" />
        ))}
      </div>
    )
  else if (view.t === 'proiect') {
    const p = ps.find((x) => x.id === view.id)
    body = p ? <Proiect p={p} vm={vm} go={go} /> : null
  } else if (view.t === 'job') {
    body = vm.jobs.has(view.id) ? (
      <Job id={view.id} vm={vm} go={go} ore={hours.byJob[view.id] ?? 0} deschide={setFisa} reload={reload} />
    ) : null
  } else if (view.t === 'partener')
    body = <PartenerPage party={view.party} nume={view.nume} vm={vm} go={go} tab={ptab} setTab={setPtab} deschide={setFisa} reload={reload} />
  else body = <Top ps={ps} vm={vm} go={go} tab={tab} setTab={setTab} culori={culori} deschide={setFisa} />

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-6 md:px-8">
      {body ?? <Top ps={ps} vm={vm!} go={go} tab={tab} setTab={setTab} culori={culori} deschide={setFisa} />}
      {fisa && vm && <Fisa st={fisa} vm={vm} set={setFisa} reload={reload} />}
    </div>
  )
}

interface Nav {
  vm: SitVM
  go: (v: View) => void
}

// ── stratul 1: toate proiectele ──────────────────────────────────────────

function Top({
  ps,
  vm,
  go,
  tab,
  setTab,
  culori,
  deschide,
}: Nav & {
  ps: ProjectWithKpis[]
  tab: Tab
  setTab: (t: Tab) => void
  culori: Map<string, string>
  deschide: (f: FisaState) => void
}) {
  const all = vm.total(ps.flatMap((p) => p.jobs.map((j) => j.id)))
  const dedR = vm.parteneri.filter((p) => p.party === 'sub').reduce((a, p) => a + vm.fin('sub', p.nume).tot.dedRamas, 0)
  const pills = (x: Cifre) => [
    { text: `${compact(x.masurat)} măsurat` },
    ...(x.wip > 0 ? [{ text: `${compact(x.wip)} în lucru`, tone: 'warn' as const }] : []),
  ]
  return (
    <>
      <PageHeader title="Situații" pill={dataRo(todayIso())} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Produs" value={k(all.client.produs)} pills={pills(all.client)} />
        <StatCard label="Subcontractori" value={k(all.sub.produs)} pills={pills(all.sub)} />
        <StatCard label="De încasat" value={k(all.client.rest)} pills={[{ text: nSit(all.client.n) }]} />
        <StatCard
          label="De plătit"
          value={k(all.sub.rest)}
          pills={[{ text: nSit(all.sub.n) }, ...(dedR > 0 ? [{ text: `${compact(dedR)} de dedus`, tone: 'warn' as const }] : [])]}
        />
      </div>
      <div className="mb-4 mt-6 max-w-full overflow-x-auto">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'proiecte', label: `Proiecte · ${ps.length}` },
            { value: 'parteneri', label: `Parteneri · ${vm.parteneri.length}` },
            { value: 'situatii', label: `Situații · ${vm.sits.length}` },
          ]}
        />
      </div>
      {tab === 'situatii' ? (
        <Toate vm={vm} deschide={deschide} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tab === 'proiecte'
            ? ps.map((p) => <ProiectCard key={p.id} p={p} vm={vm} go={go} fundal={fundalClient(culori, p.client)} />)
            : vm.parteneri.map((p) => <PartenerCard key={p.key} party={p.party} nume={p.nume} vm={vm} go={go} />)}
        </div>
      )}
    </>
  )
}

function Pereche({ children }: { children: ReactNode }) {
  return <div className="mt-4 grid grid-cols-2 gap-4">{children}</div>
}

function Celula({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sub font-medium text-ink-3">{label}</p>
      <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] tabular-nums text-ink-1">{children}</p>
      {sub}
    </div>
  )
}

function ProiectCard({ p, vm, go, fundal }: Nav & { p: ProjectWithKpis; fundal: string }) {
  const t = vm.total(p.jobs.map((j) => j.id))
  const gata = p.jobs.filter((j) => j.completed_at).length
  const c = t.client
  return (
    <Card onClick={() => go({ t: 'proiect', id: p.id })} className={fundal}>
      <h3 className="truncate text-card font-semibold text-ink-1">{titlu(p)}</h3>
      <p className="mt-0.5 text-sub text-ink-3">
        {p.jobs.length} {p.jobs.length === 1 ? 'job' : 'joburi'}
        {gata > 0 && ` · ${gata} ${gata === 1 ? 'finalizat' : 'finalizate'}`}
      </p>
      <Pereche>
        <Celula label="Produs" sub={<Sub x={c} party="client" />}>
          {val(c.produs)}
        </Celula>
        <Celula label="Subcontractori" sub={<Sub x={t.sub} party="sub" />}>
          {val(t.sub.produs)}
        </Celula>
      </Pereche>
      <div className="mt-3">
        <Bara x={c} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sub text-ink-3 tabular-nums">
        {c.produs ? (
          <>
            <Leg c="bg-accent">{compact(c.masurat)} măsurat</Leg>
            {c.wip > 0 && <Leg c="bg-warn-fill">{compact(c.wip)} în lucru</Leg>}
            {c.contract > 0 && <span className="ml-auto">din {compact(c.contract)}</span>}
          </>
        ) : (
          'nimic măsurat încă'
        )}
      </p>
    </Card>
  )
}

function Leg({ c, children }: { c: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className={`h-[7px] w-[7px] rounded-[2px] ${c}`} />
      {children}
    </span>
  )
}

function PartenerCard({ party, nume, vm, go }: Nav & { party: Side; nume: string }) {
  const f = vm.fin(party, nume)
  const cl = party === 'client'
  const jos = [
    f.tot.platit > 0 && `${compact(f.tot.platit)} ${cl ? 'încasat' : 'plătit'}`,
    f.tot.dedus > 0 && `${compact(f.tot.dedus)} dedus`,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Card onClick={() => go({ t: 'partener', party, nume })}>
      <h3 className="truncate text-card font-semibold text-ink-1">{nume}</h3>
      <p className="mt-0.5 text-sub text-ink-3">
        {parteText(party)} · {nSit(f.rows.length)}
      </p>
      <Pereche>
        <Celula label="Situații" sub={<span className="mt-0.5 block min-h-[17px] text-sub text-ink-3 tabular-nums">{jos}</span>}>
          {val(f.tot.val)}
        </Celula>
        <Celula
          label={cl ? 'De încasat' : 'De plătit'}
          sub={
            <span className="mt-0.5 block min-h-[17px] text-sub text-warn tabular-nums">
              {f.tot.dedRamas > 0 && `${compact(f.tot.dedRamas)} de dedus`}
            </span>
          }
        >
          {f.tot.rest > 0 ? k(f.tot.rest) : <span className="text-ink-4">0 lei</span>}
        </Celula>
      </Pereche>
    </Card>
  )
}

// ── tabelul de situații (lista mare și pagina partenerului) ──────────────

function SitTabel({
  vm,
  sits,
  deschide,
  partener,
  rest,
}: {
  vm: SitVM
  sits: Sit[]
  deschide: (f: FisaState) => void
  /** coloana „Partener" (lista mare) */
  partener?: boolean
  /** coloana „Rest" (pagina partenerului) */
  rest?: string
}) {
  const cols = partener
    ? 'md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_86px_120px_92px]'
    : 'md:grid-cols-[minmax(0,1.7fr)_86px_120px_130px_92px]'
  const grid = `grid grid-cols-[minmax(0,1fr)_72px_92px] items-center gap-x-3 px-5 md:gap-x-4 ${cols}`
  return (
    <Card className="!p-0 overflow-hidden">
      <div className={`${grid} border-b border-line-1 py-2.5 ${TH}`}>
        <span>Situație de lucrări</span>
        {partener && <span className="hidden md:block">Partener</span>}
        <span>Data</span>
        <span className={`text-right ${rest ? 'hidden md:block' : ''}`}>Valoare</span>
        {rest && <span className="text-right">{rest}</span>}
        <span className="hidden md:block" />
      </div>
      {sits.length === 0 && <p className="px-5 py-6 text-row text-ink-3">Nicio situație</p>}
      {sits.map((s) => {
        const j = vm.jobs.get(s.jobId)!
        const r = vm.row(s)
        const st = stareSit(s, r)
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => deschide({ tip: 'sit', id: s.id })}
            className={`${grid} w-full border-b border-line-1 py-3 text-left text-row transition-colors last:border-b-0 hover:bg-paper-1`}
          >
            <span className="min-w-0">
              <b className="flex font-semibold text-ink-1">
                <span className="truncate">{j.name}</span>
                <span className="shrink-0 whitespace-pre"> · nr. {s.nr}</span>
              </b>
              <span className="block truncate text-sub text-ink-3">
                {partener ? (
                  <>
                    <span className="md:hidden">{s.partener}</span>
                    <span className="hidden md:inline">{j.proiect}</span>
                  </>
                ) : (
                  j.proiect
                )}
              </span>
            </span>
            {partener && (
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-ink-1">{s.partener}</span>
                <span className="block text-sub text-ink-3">{parteText(s.party)}</span>
              </span>
            )}
            <span className="tabular-nums text-ink-2">{zi(s.date)}</span>
            <span className="flex flex-col items-end gap-1 md:contents">
              <span className={`text-right tabular-nums ${rest ? 'hidden text-ink-2 md:block' : 'font-semibold text-ink-1'}`}>
                {lei2(s.val)}
              </span>
              {rest && <span className="text-right font-semibold tabular-nums text-ink-1">{r ? lei2(r.rest) : '–'}</span>}
              <span className="text-right">
                <Pill tone={st.tone}>{st.text}</Pill>
              </span>
            </span>
          </button>
        )
      })}
    </Card>
  )
}

function Toate({ vm, deschide }: { vm: SitVM; deschide: (f: FisaState) => void }) {
  const sits = useMemo(() => [...vm.sits].sort((a, b) => b.date.localeCompare(a.date) || b.nr - a.nr), [vm])
  return <SitTabel vm={vm} sits={sits} deschide={deschide} partener />
}

// ── stratul 2: proiectul ─────────────────────────────────────────────────

function Proiect({ p, vm, go }: Nav & { p: ProjectWithKpis }) {
  const t = vm.total(p.jobs.map((j) => j.id))
  const cols = 'md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_10px]'
  return (
    <>
      <PageHeader title={titlu(p)} back={<BackLink label="Situații" onClick={() => go({ t: 'top' })} />} />
      <Card>
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">
          <Cifra label="Produs" sub={t.client.wip > 0 && <span className="text-warn">{compact(t.client.wip)} în lucru</span>}>
            {val(t.client.produs)}
          </Cifra>
          <Cifra label="Subcontractori" sub={t.sub.wip > 0 && <span className="text-warn">{compact(t.sub.wip)} în lucru</span>}>
            {val(t.sub.produs)}
          </Cifra>
          <Cifra label="De încasat" sub={t.client.n > 0 && nSit(t.client.n)}>
            {k(t.client.rest)}
          </Cifra>
          <Cifra label="De plătit" sub={t.sub.n > 0 && nSit(t.sub.n)}>
            {k(t.sub.rest)}
          </Cifra>
        </div>
      </Card>
      <Card className="mt-4 !p-0 overflow-hidden">
        <div className={`hidden gap-x-4 border-b border-line-1 px-5 py-2.5 md:grid ${cols} ${TH}`}>
          <span>Job</span>
          <span>Produs</span>
          <span>Subcontractor</span>
          <span />
        </div>
        {p.jobs.map((jr) => {
          const j = vm.jobs.get(jr.id)
          if (!j) return null
          const c = vm.cifre(j.id, 'client')!
          const s = vm.cifre(j.id, 'sub')
          return (
            <button
              key={j.id}
              type="button"
              onClick={() => go({ t: 'job', id: j.id })}
              className={`grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10px] items-center gap-x-4 gap-y-2 border-b border-line-1 px-5 py-3.5 text-left transition-colors last:border-b-0 hover:bg-paper-1 ${cols}`}
            >
              <span className="col-span-3 min-w-0 md:col-span-1">
                <b className="block truncate text-card font-semibold text-ink-1">{j.name}</b>
                {(j.sub || j.gata) && (
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {j.sub && <Pill>{j.sub}</Pill>}
                    {j.gata && <Pill tone="pos">Finalizat</Pill>}
                  </span>
                )}
              </span>
              <Bani label="Produs" v={c.produs} sub={<Sub x={c} party="client" wip />} />
              {s ? <Bani label="Subcontractor" v={s.produs} sub={<Sub x={s} party="sub" wip />} /> : <Bani label="Subcontractor" v={0} />}
              <Chev />
            </button>
          )
        })}
      </Card>
    </>
  )
}

function Bani({ label, v, sub }: { label: string; v: number; sub?: ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block text-meta text-ink-3 md:hidden">{label}</span>
      <b className="block text-card font-semibold tabular-nums text-ink-1">{val(v)}</b>
      {sub}
    </span>
  )
}

// ── stratul 3: jobul ─────────────────────────────────────────────────────

function Job({
  id,
  vm,
  go,
  ore,
  deschide,
  reload,
}: Nav & { id: string; ore: number; deschide: (f: FisaState) => void; reload: () => Promise<void> }) {
  const j = vm.jobs.get(id)!
  return (
    <>
      <PageHeader
        title={j.name}
        back={<BackLink label={j.proiect} onClick={() => go({ t: 'proiect', id: j.projectId })} />}
        pill={
          (j.gata || ore > 0) && (
            <span className="flex flex-wrap gap-1.5">
              {j.gata && <Pill tone="pos">Finalizat</Pill>}
              {ore > 0 && <Pill>{num(ore)} ore manoperă proprie</Pill>}
            </span>
          )
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Parte id={id} party="client" vm={vm} go={go} deschide={deschide} reload={reload} />
        {j.sub || vm.cifre(id, 'sub') ? (
          <Parte id={id} party="sub" vm={vm} go={go} deschide={deschide} reload={reload} />
        ) : (
          <div className="flex min-h-[120px] items-center justify-center rounded-card border border-dashed border-line-3 text-row font-semibold text-ink-3">
            Fără subcontractor
          </div>
        )}
      </div>
    </>
  )
}

function Parte({
  id,
  party,
  vm,
  go,
  deschide,
  reload,
}: Nav & { id: string; party: Side; deschide: (f: FisaState) => void; reload: () => Promise<void> }) {
  const j = vm.jobs.get(id)!
  const x = vm.cifre(id, party)!
  const cl = party === 'client'
  const nume = cl ? j.client : (j.sub ?? 'Subcontractor')
  const sits = vm.sits.filter((s) => s.jobId === id && s.party === party).sort((a, b) => a.nr - b.nr)
  const gol = !x.contract && !x.produs
  const row = 'grid grid-cols-[minmax(0,1fr)_72px_92px_8px] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_84px_110px_86px_8px]'
  return (
    <Card>
      <p className="text-sub text-ink-3">
        {parteText(party)} ·{' '}
        <button type="button" onClick={() => go({ t: 'partener', party, nume })} className="font-semibold text-accent-ink hover:underline">
          {nume}
        </button>
      </p>
      {gol ? (
        <p className="mt-2 text-[30px] font-bold text-ink-4">–</p>
      ) : (
        <>
          <p className="mt-2 text-[30px] font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-ink-1">
            {lei2(x.produs)}
            <span className="ml-1.5 text-row font-medium tracking-normal text-ink-3">lei produs</span>
          </p>
          <div className="mt-3">
            <Bara x={x} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-row">
            <Tri t="Contract" v={x.contract ? lei2(x.contract) : '–'} />
            <Tri t="Măsurat" v={lei2(x.masurat)} />
            <Tri t="În lucru" v={lei2(x.wip)} warn={x.wip > 0} />
          </dl>
        </>
      )}
      {sits.length > 0 && (
        <div className="mt-4">
          <div className={`${row} border-b border-line-1 pb-2 ${TH}`}>
            <span>Situație</span>
            <span>Data</span>
            <span className="text-right">Valoare</span>
            <span className="hidden sm:block" />
            <span />
          </div>
          {sits.map((s) => {
            const st = stareSit(s, vm.row(s))
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => deschide({ tip: 'sit', id: s.id })}
                className={`${row} -mx-2 w-[calc(100%+16px)] rounded-chip border-b border-line-1 px-2 py-2.5 text-left text-row transition-colors last:border-b-0 hover:bg-paper-1`}
              >
                <b className="truncate font-semibold text-ink-1">Situația {s.nr}</b>
                <span className="tabular-nums text-ink-2">{zi(s.date)}</span>
                <span className="flex flex-col items-end gap-1 sm:contents">
                  <span className="text-right font-semibold tabular-nums text-ink-1">{lei2(s.val)}</span>
                  <span className="text-right">
                    <Pill tone={st.tone}>{st.text}</Pill>
                  </span>
                </span>
                <Chev />
              </button>
            )
          })}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Garantie key={vm.gar(id, party)} jobId={id} party={party} pct={vm.gar(id, party)} reload={reload} />
        {x.wip > 0 ? (
          <PrimaryButton onClick={() => deschide({ tip: 'nou', jobId: id, party })}>Situație nouă</PrimaryButton>
        ) : (
          <GhostButton onClick={() => deschide({ tip: 'nou', jobId: id, party })}>Situație nouă</GhostButton>
        )}
      </div>
    </Card>
  )
}

function Tri({ t, v, warn }: { t: string; v: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-sub text-ink-3">{t}</dt>
      <dd className={`mt-0.5 truncate font-semibold tabular-nums ${warn ? 'text-warn' : 'text-ink-1'}`}>{v}</dd>
    </div>
  )
}

/** Garanția de bună execuție, procent pe job și parte. 0 unde nu e. */
function Garantie({ jobId, party, pct, reload }: { jobId: string; party: Side; pct: number; reload: () => Promise<void> }) {
  const [v, setV] = useState(String(pct).replace('.', ','))
  async function salveaza() {
    const n = Math.min(100, Math.max(0, toNum(v) || 0))
    if (n === pct) return
    try {
      await setGarantie(jobId, party, n)
      await reload()
    } catch (e) {
      toast(mesaj(e))
    }
  }
  return (
    <label className="flex items-center gap-1.5 text-sub text-ink-3">
      Garanție
      <input
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => void salveaza()}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="w-[52px] rounded-chip border border-line-2 bg-paper-0 px-2 py-1 text-right text-row tabular-nums text-ink-1 outline-none focus:border-accent"
      />
      %
    </label>
  )
}

// ── partenerul ───────────────────────────────────────────────────────────

function PartenerPage({
  party,
  nume,
  vm,
  go,
  tab: tabIn,
  setTab,
  deschide,
  reload,
}: Nav & {
  party: Side
  nume: string
  tab: PTab
  setTab: (t: PTab) => void
  deschide: (f: FisaState) => void
  reload: () => Promise<void>
}) {
  const f = vm.fin(party, nume)
  const cl = party === 'client'
  const tab = cl && tabIn === 'ded' ? 'sit' : tabIn
  const warn = (t: string | false) => t && <span className="text-warn">{t}</span>
  return (
    <>
      <PageHeader title={nume} pill={parteText(party)} back={<BackLink label="Situații" onClick={() => go({ t: 'top' })} />} />
      <Card>
        <div className={`grid grid-cols-2 gap-x-4 gap-y-5 ${cl ? 'md:grid-cols-3' : 'md:grid-cols-4'}`}>
          <Cifra label="Situații" sub={f.tot.gar > 0 && `${lei2(f.tot.gar)} garanție`}>
            {lei2(f.tot.val)}
          </Cifra>
          <Cifra label={cl ? 'Încasat' : 'Plătit'} sub={warn(f.avans > 0 && `${lei2(f.avans)} avans`)}>
            {lei2(f.tot.platit)}
          </Cifra>
          {!cl && (
            <Cifra label="Deduceri" sub={warn(f.tot.dedRamas > 0 && `${lei2(f.tot.dedRamas)} de dedus`)}>
              {lei2(f.tot.dedus)}
            </Cifra>
          )}
          <Cifra label={cl ? 'De încasat' : 'De plătit'} sub={f.tot.n > 0 && nSit(f.tot.n)}>
            {lei2(f.tot.rest)}
          </Cifra>
        </div>
      </Card>
      <div className="mb-4 mt-6 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'sit' as PTab, label: `Situații · ${f.rows.length}` },
              { value: 'plati' as PTab, label: `${cl ? 'Încasări' : 'Plăți'} · ${f.plati.length}` },
              ...(cl ? [] : [{ value: 'ded' as PTab, label: `Deduceri · ${f.ded.length}` }]),
            ]}
          />
        </div>
        <span className="flex-1" />
        {!cl && <GhostButton onClick={() => deschide({ tip: 'ded', partener: nume })}>Deducere nouă</GhostButton>}
        <PrimaryButton onClick={() => deschide({ tip: 'plata', party, partener: nume })}>{cl ? 'Încasare nouă' : 'Plată nouă'}</PrimaryButton>
      </div>
      {tab === 'sit' ? (
        <SitTabel vm={vm} sits={f.rows} deschide={deschide} rest={cl ? 'Rest de încasat' : 'Rest de plată'} />
      ) : (
        <Miscari
          cap={tab === 'plati' ? ['Data', 'Document', 'Sumă'] : ['Data', 'Motiv', 'Sumă', 'De dedus']}
          gol={tab === 'plati' ? (cl ? 'Nicio încasare' : 'Nicio plată') : 'Nicio deducere'}
          sterge={(id) =>
            void stergeMiscare(id)
              .then(reload)
              .catch((e) => toast(mesaj(e)))
          }
          rows={(tab === 'plati' ? f.plati : f.ded).map((m) => ({
            id: m.id,
            data: zi(m.data),
            text: m.document ?? '',
            suma: m.suma,
            ramas: 'ramas' in m ? (m.ramas as number) : undefined,
          }))}
        />
      )}
    </>
  )
}

function Miscari({
  cap,
  gol,
  rows,
  sterge,
}: {
  cap: string[]
  gol: string
  sterge: (id: string) => void
  rows: { id: string; data: string; text: string; suma: number; ramas?: number }[]
}) {
  const cuRamas = cap.length === 4
  const grid = `grid items-center gap-x-4 px-5 ${cuRamas ? 'grid-cols-[70px_minmax(0,1fr)_auto_auto_28px] md:grid-cols-[90px_minmax(0,1fr)_120px_120px_64px]' : 'grid-cols-[70px_minmax(0,1fr)_auto_28px] md:grid-cols-[90px_minmax(0,1fr)_120px_64px]'}`
  return (
    <Card className="!p-0 overflow-hidden">
      <div className={`${grid} border-b border-line-1 py-2.5 ${TH}`}>
        {cap.map((c, i) => (
          <span key={c} className={i >= 2 ? 'text-right' : ''}>
            {c}
          </span>
        ))}
        <span />
      </div>
      {rows.length === 0 && <p className="px-5 py-6 text-row text-ink-3">{gol}</p>}
      {rows.map((m) => (
        <div key={m.id} className={`${grid} border-b border-line-1 py-2 text-row last:border-b-0`}>
          <span className="tabular-nums text-ink-2">{m.data}</span>
          <span className="min-w-0 truncate text-ink-1">{m.text}</span>
          <span className={`text-right tabular-nums ${cuRamas ? 'text-ink-2' : 'font-semibold text-ink-1'}`}>{lei2(m.suma)}</span>
          {cuRamas && (
            <span className={`text-right font-semibold tabular-nums ${m.ramas ? 'text-warn' : 'text-ink-4'}`}>{lei2(m.ramas ?? 0)}</span>
          )}
          <span className="flex justify-end">
            <DangerButton label="✕" armedLabel="Șterge" onConfirmed={() => sterge(m.id)} className="!px-2 !py-1" />
          </span>
        </div>
      ))}
    </Card>
  )
}

// Modulul „Situații": situațiile de lucrări și banii lor.
//  · sus: patru cifre și trei file (Proiecte, Parteneri, Situații de plată)
//  · proiectul: cifrele lui, un bloc pe job, situația financiară cu beneficiarul
//    și cu fiecare subcontractor
//  · jobul: panou lateral ca în Notion (trei sferturi; blocurile joburilor rămân
//    în stânga, mai mici) care se poate întinde pe toată pagina;
//    are tot ce ține de job: rezumat, situația financiară, cantitățile pe situații
//  · o situație: fișa din Fise.tsx (de acolo se schimbă și starea)
// De la proiect în jos sunt tabele de lucru, nu carduri.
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
import { manoperaProiect, useLabourHours } from '../../data/labour'
import type { OreJob } from '../../domain/labour'
import { todayIso, type ProjectWithKpis } from '../../data/projects'
import { mesaj, randuriExport, setGarantie, stergeMiscare, useSituatii, type JobInfo, type SitVM } from '../../data/situatii'
import { csv, descarca } from '../../lib/csv'
import { stadiu, stareSit, type Cifre, type Side, type Sit, type Stadiu } from '../../domain/sitfin'
import { contract, linesOf, masAditCum, masCum, masOf, r2, titluCap, valEarned, valMas } from '../../domain/situatii'
import { culoriClienti, fundalClient } from '../../lib/clienti'
import { compact, dataRo, lei, num, toNum } from '../../lib/format'
import { nr as cant } from '../project/tracker/bits'
import { Fisa, lei2, parteText, zi, type FisaState } from './Fise'

type View =
  | { t: 'top' }
  | { t: 'proiect'; id: string; job?: string; full?: boolean }
  | { t: 'partener'; party: Side; nume: string }
type Tab = 'proiecte' | 'parteneri' | 'situatii'

const nSit = (n: number) => `${n} ${n === 1 ? 'situație' : 'situații'}`
const k = (x: number) => `${compact(x)} lei`
const NIL = <span className="text-ink-4">–</span>
const val = (x: number) => (x ? k(x) : NIL)
const titlu = (p: ProjectWithKpis) => (p.client ? `${p.client} - ${p.name}` : p.name)
const numeParte = (j: JobInfo, party: Side) => (party === 'client' ? j.client : (j.sub ?? 'Subcontractor'))
/** „Contract nr. 241 / 19.08.2026" → „241 / 19.08.2026" (coloana se numește deja „Contract"). */
const ctrScurt = (c: string) => c.replace(/^contract(ul)?\s*(nr\.?)?\s*/i, '')
const zileDe = (iso: string) => Math.max(0, Math.floor((Date.parse(todayIso()) - Date.parse(iso)) / 864e5))

// ── bucăți comune ────────────────────────────────────────────────────────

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

/** Rândul mic de sub o sumă: ce mai e de încasat / de plătit. */
function Sub({ x, party }: { x: Cifre; party: Side }) {
  const cl = party === 'client'
  return (
    <span className="mt-0.5 block min-h-[17px] text-sub text-ink-3 tabular-nums">
      {x.rest > 0 ? (
        `${compact(x.rest)} ${cl ? 'de încasat' : 'de plătit'}`
      ) : x.sem > 0 ? (
        <span className="text-pos-pill">✓ {cl ? 'încasat' : 'plătit'}</span>
      ) : null}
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

function Celula({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sub font-medium text-ink-3">{label}</p>
      <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] tabular-nums text-ink-1">{children}</p>
      {sub}
    </div>
  )
}

// Tabelul de lucru: antetul și prima coloană rămân pe loc la derulare.
const TH =
  'sticky top-0 z-10 whitespace-nowrap border-b border-line-2 bg-paper-1 px-2 py-2 text-th font-semibold uppercase tracking-[0.06em] text-ink-3'
const TD = 'border-b border-line-1 px-2 py-2 first:pl-4 last:pr-4'
const C1 = 'sticky left-0 z-[5] bg-paper-0 group-hover:bg-paper-1'
const TH1 = `${TH} left-0 !z-20 !pl-4 text-left`
const R = 'text-right tabular-nums'
const TF = 'border-t border-line-2 bg-paper-1 px-2 py-2 font-semibold text-ink-1 first:pl-4 last:pr-4'

function Tabel({
  titlu,
  action,
  children,
  minW = 720,
  jos,
}: {
  titlu?: ReactNode
  action?: ReactNode
  children: ReactNode
  minW?: number
  jos?: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-card border border-line-2 bg-paper-0 shadow-e1">
      {(titlu || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-2 px-4 py-2.5">
          <h3 className="text-card font-semibold text-ink-1">{titlu}</h3>
          {action}
        </div>
      )}
      <div className="max-h-[72vh] overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-row" style={{ minWidth: minW }}>
          {children}
        </table>
      </div>
      {jos}
    </section>
  )
}

const SELECT =
  'h-9 rounded-btn border border-line-3 bg-paper-0 px-2.5 text-row font-medium text-ink-1 outline-none hover:border-ink-4 focus:border-accent'

/** Starea unei situații, ca buton: deschide fișa de unde se semnează, se facturează, se plătește. */
function StareBtn({ st, onClick }: { st: { text: string; tone: Parameters<typeof Pill>[0]['tone'] }; onClick: () => void }) {
  return (
    <button
      type="button"
      title="Schimbă starea"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className="inline-flex items-center gap-1 rounded-full transition-transform hover:brightness-95 active:scale-95"
    >
      <Pill tone={st.tone}>
        {st.text}
        <span aria-hidden="true" className="ml-1 text-[9px]">
          ▾
        </span>
      </Pill>
    </button>
  )
}

// ── ecranul ──────────────────────────────────────────────────────────────

export function SituatiiView({
  projects,
  start,
  onTracker,
}: {
  projects: ProjectWithKpis[]
  /** deschide direct un job (venit din trackerul lui) */
  start?: { projectId: string; jobId: string } | null
  /** deschide trackerul unui job */
  onTracker?: (projectId: string, jobId: string) => void
}) {
  const { vm, error, reload } = useSituatii(projects)
  const { hours } = useLabourHours()
  const [view, setView] = useState<View>(start ? { t: 'proiect', id: start.projectId, job: start.jobId } : { t: 'top' })
  const [tab, setTab] = useState<Tab>('proiecte')
  const [fisa, setFisa] = useState<FisaState | null>(null)
  const go = (v: View) => {
    setView(v)
    // în același proiect (deschid sau închid un job) pagina rămâne pe loc
    if (!(v.t === 'proiect' && view.t === 'proiect' && v.id === view.id)) window.scrollTo(0, 0)
  }
  const ps = useMemo(() => projects.filter((p) => p.jobs.length > 0), [projects])
  const culori = useMemo(() => culoriClienti(projects.map((p) => p.client)), [projects])

  let body: ReactNode = null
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
    if (p) body = <Proiect p={p} view={view} vm={vm} go={go} ore={manoperaProiect(p, hours)} deschide={setFisa} reload={reload} onTracker={onTracker} />
  } else if (view.t === 'partener')
    body = <PartenerPage party={view.party} nume={view.nume} vm={vm} go={go} deschide={setFisa} reload={reload} />
  if (!body && vm) body = <Top ps={ps} vm={vm} go={go} tab={tab} setTab={setTab} culori={culori} deschide={setFisa} />

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-6 md:px-8">
      {body}
      {fisa && vm && <Fisa st={fisa} vm={vm} set={setFisa} reload={reload} />}
    </div>
  )
}

interface Nav {
  vm: SitVM
  go: (v: View) => void
}
type Deschide = (f: FisaState) => void

// ── sus: toate proiectele ────────────────────────────────────────────────

function Top({
  ps,
  vm,
  go,
  tab,
  setTab,
  culori,
  deschide,
}: Nav & { ps: ProjectWithKpis[]; tab: Tab; setTab: (t: Tab) => void; culori: Map<string, string>; deschide: Deschide }) {
  const all = vm.total(ps.flatMap((p) => p.jobs.map((j) => j.id)))
  const dedR = vm.parteneri.filter((p) => p.party === 'sub').reduce((a, p) => a + vm.fin('sub', p.nume).tot.dedRamas, 0)
  const warn = (on: boolean, text: string) => (on ? [{ text, tone: 'warn' as const }] : [])
  const [filtru, setFiltru] = useState<Filtru>({ parte: 'toate', stare: 'toate' })
  return (
    <>
      <PageHeader
        title="Situații de lucrări"
        pill={dataRo(todayIso())}
        action={
          <GhostButton
            onClick={() =>
              vm.sits.length
                ? descarca(`Situatii de lucrari ${todayIso()}.csv`, csv(randuriExport(vm)))
                : toast('Nu există încă nicio situație de exportat.')
            }
          >
            Exportă
          </GhostButton>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Produs"
          value={k(all.client.produs)}
          pills={[{ text: `${compact(all.client.masurat)} măsurat` }, ...warn(all.client.wip > 0, `${compact(all.client.wip)} în lucru`)]}
        />
        <StatCard
          label="Subcontractori"
          value={k(all.sub.produs)}
          pills={[{ text: `${compact(all.sub.masurat)} măsurat` }, ...warn(all.sub.wip > 0, `${compact(all.sub.wip)} în lucru`)]}
        />
        <StatCard
          label="De încasat"
          value={k(all.client.rest)}
          pills={[{ text: nSit(all.client.n) }, ...warn(all.client.deFacturat > 0, `${compact(all.client.deFacturat)} de facturat`)]}
        />
        <StatCard
          label="De plătit"
          value={k(all.sub.rest)}
          pills={[{ text: nSit(all.sub.n) }, ...warn(dedR > 0, `${compact(dedR)} de dedus`)]}
        />
      </div>
      <Stadii
        vm={vm}
        alege={(f) => {
          setFiltru(f)
          setTab('situatii')
        }}
      />
      <div className="mb-4 mt-6 max-w-full overflow-x-auto">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'proiecte', label: `Proiecte · ${ps.length}` },
            { value: 'parteneri', label: `Parteneri · ${vm.parteneri.length}` },
            { value: 'situatii', label: `Situații de plată · ${vm.sits.length}` },
          ]}
        />
      </div>
      {tab === 'situatii' ? (
        <ListaSituatii vm={vm} deschide={deschide} filtru={filtru} setFiltru={setFiltru} />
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
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Celula label="Produs" sub={<Sub x={c} party="client" />}>
          {val(c.produs)}
        </Celula>
        <Celula label="Subcontractori" sub={<Sub x={t.sub} party="sub" />}>
          {val(t.sub.produs)}
        </Celula>
      </div>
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
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Celula label="Situații" sub={<span className="mt-0.5 block min-h-[17px] text-sub text-ink-3 tabular-nums">{jos}</span>}>
          {val(f.tot.val)}
        </Celula>
        <Celula
          label={cl ? 'De încasat' : 'De plătit'}
          sub={
            <span className="mt-0.5 block min-h-[17px] text-sub text-warn-pill tabular-nums">
              {f.tot.dedRamas > 0 && `${compact(f.tot.dedRamas)} de dedus`}
            </span>
          }
        >
          {f.tot.rest > 0 ? k(f.tot.rest) : <span className="text-ink-3">0 lei</span>}
        </Celula>
      </div>
    </Card>
  )
}

// ── situațiile pe stadii: ce așteaptă semnătură, factură sau bani ────────

const STADII: { key: Exclude<Stadiu, 'platita'>; label: string }[] = [
  { key: 'ciorna', label: 'Ciornă' },
  { key: 'semnata', label: 'Semnată' },
  { key: 'facturata', label: 'Facturată' },
]

/** Câte situații sunt în fiecare stadiu și cât valorează. Cele plătite nu apar: sunt închise. */
function Stadii({ vm, alege }: { vm: SitVM; alege: (f: Filtru) => void }) {
  const cel = (party: Side, st: Stadiu) => {
    const l = vm.sits.map((s) => ({ s, r: vm.row(s) })).filter((x) => x.s.party === party && stadiu(x.s, x.r) === st)
    return { n: l.length, v: r2(l.reduce((a, x) => a + (st === 'facturata' ? (x.r?.rest ?? 0) : x.s.val), 0)) }
  }
  return (
    <section className="mt-4 overflow-hidden rounded-card border border-line-2 bg-paper-0 shadow-e1">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-row" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              <th className={TH1}>Situații pe stadii</th>
              {STADII.map((x) => (
                <th key={x.key} className={`${TH} !px-4 text-right`}>
                  {x.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(['client', 'sub'] as Side[]).map((party) => (
              <tr key={party} className="group">
                <td className={`${TD} ${C1} font-semibold text-ink-1`}>{party === 'client' ? 'Beneficiari' : 'Subcontractori'}</td>
                {STADII.map((x) => {
                  const c = cel(party, x.key)
                  return (
                    <td key={x.key} className={`${TD} !p-0 text-right`}>
                      <button
                        type="button"
                        onClick={() => alege({ parte: party, stare: x.key })}
                        className="flex w-full items-baseline justify-end gap-2 px-4 py-2.5 tabular-nums hover:bg-paper-1 active:bg-paper-2"
                      >
                        {c.n > 0 ? (
                          <>
                            <b className="text-card font-bold text-ink-1">{c.n}</b>
                            <span className="text-ink-2">{lei2(c.v)} lei</span>
                          </>
                        ) : (
                          <span className="text-ink-3">0</span>
                        )}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// ── fila „Situații de plată": toate situațiile, într-un tabel ────────────

type FParte = 'toate' | Side
type FStare = 'toate' | Stadiu
const LUNI = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.']
const luna = (ym: string) => `${LUNI[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`

/** Lucrările dintr-o situație, pe scurt. */
function lucrariScurt(s: Sit): string {
  if (!s.lucrari.length) return s.text ?? ''
  const d = s.lucrari.map((l) => l.den)
  return d.length > 2 ? `${d.slice(0, 2).join(', ')} + ${d.length - 2}` : d.join(', ')
}

interface Filtru {
  parte: FParte
  stare: FStare
}

function ListaSituatii({ vm, deschide, filtru, setFiltru }: { vm: SitVM; deschide: Deschide; filtru: Filtru; setFiltru: (f: Filtru) => void }) {
  const { parte, stare } = filtru
  const setParte = (p: FParte) => setFiltru({ ...filtru, parte: p })
  const setStare = (s: FStare) => setFiltru({ ...filtru, stare: s })
  const [per, setPer] = useState('toate')
  const luni = useMemo(() => [...new Set(vm.sits.map((s) => s.date.slice(0, 7)))].sort().reverse(), [vm])
  const rows = useMemo(
    () =>
      vm.sits
        .map((s) => ({ s, r: vm.row(s) }))
        .filter(({ s, r }) => {
          if (parte !== 'toate' && s.party !== parte) return false
          if (per !== 'toate' && !s.date.startsWith(per)) return false
          return stare === 'toate' || stadiu(s, r) === stare
        })
        .sort((a, b) => b.s.date.localeCompare(a.s.date) || b.s.nr - a.s.nr),
    [vm, parte, stare, per]
  )
  const tVal = r2(rows.reduce((a, x) => a + x.s.val, 0))
  const tRest = r2(rows.reduce((a, x) => a + (x.r?.rest ?? 0), 0))
  return (
    <Tabel
      minW={900}
      titlu={
        <span className="flex flex-wrap items-center gap-2">
          <SegmentedControl<FParte>
            value={parte}
            onChange={setParte}
            options={[
              { value: 'toate', label: 'Toate' },
              { value: 'client', label: 'Beneficiari' },
              { value: 'sub', label: 'Subcontractori' },
            ]}
          />
          <select aria-label="Stare" className={SELECT} value={stare} onChange={(e) => setStare(e.target.value as FStare)}>
            <option value="toate">Toate stările</option>
            <option value="ciorna">Ciorne</option>
            <option value="semnata">Semnate</option>
            <option value="facturata">Facturate</option>
            <option value="platita">Plătite sau încasate</option>
          </select>
          <select aria-label="Luna" className={SELECT} value={per} onChange={(e) => setPer(e.target.value)}>
            <option value="toate">Toate lunile</option>
            {luni.map((m) => (
              <option key={m} value={m}>
                {luna(m)}
              </option>
            ))}
          </select>
        </span>
      }
    >
      <thead>
        <tr>
          <th className={TH1}>Proiect</th>
          <th className={`${TH} text-right`}>Nr.</th>
          <th className={`${TH} text-left`}>Job</th>
          <th className={`${TH} text-left`}>Lucrări</th>
          <th className={`${TH} text-left`}>Partener</th>
          <th className={`${TH} text-left`}>Data</th>
          <th className={`${TH} text-right`}>Valoare</th>
          <th className={`${TH} text-right`}>Rest</th>
          <th className={`${TH} text-left`}>Stare</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={9} className="px-3 py-6 text-ink-3">
              Nicio situație
            </td>
          </tr>
        )}
        {rows.map(({ s, r }) => {
          const j = vm.jobs.get(s.jobId)!
          const st = stareSit(s, r)
          return (
            <tr key={s.id} onClick={() => deschide({ tip: 'sit', id: s.id })} className="group cursor-pointer hover:bg-paper-1 active:bg-paper-2">
              <td className={`${TD} ${C1} font-medium text-ink-1`}>
                <div className="max-w-[34vw] truncate md:max-w-[150px] xl:max-w-[240px]">{j.proiect}</div>
              </td>
              <td className={`${TD} ${R}`}>
                <button type="button" className="font-semibold text-accent-ink hover:underline">
                  {s.nr}
                </button>
              </td>
              <td className={`${TD} text-ink-1`}>
                <div className="max-w-[150px] truncate xl:max-w-[220px]">{j.name}</div>
              </td>
              <td className={`${TD} text-ink-2`} title={s.lucrari.map((l) => l.den).join('\n') || undefined}>
                <div className="max-w-[150px] truncate xl:max-w-[300px]">{lucrariScurt(s) || NIL}</div>
              </td>
              <td className={`${TD} whitespace-nowrap`}>
                <span className="block text-ink-1">{s.partener}</span>
                <span className="block text-sub text-ink-3">{parteText(s.party)}</span>
              </td>
              <td className={`${TD} whitespace-nowrap tabular-nums text-ink-2`}>{zi(s.date)}</td>
              <td className={`${TD} ${R} font-semibold text-ink-1`}>{lei2(s.val)}</td>
              <td className={`${TD} ${R} ${r && r.rest > 0 ? 'font-semibold text-ink-1' : 'text-ink-3'}`}>{r ? lei2(r.rest) : '–'}</td>
              <td className={`${TD} whitespace-nowrap`}>
                <StareBtn st={st} onClick={() => deschide({ tip: 'stare', id: s.id })} />
              </td>
            </tr>
          )
        })}
      </tbody>
      <tfoot>
        <tr>
          <td className={`${TF} sticky left-0`} colSpan={6}>
            Total · {nSit(rows.length)}
          </td>
          <td className={`${TF} ${R}`}>{lei2(tVal)}</td>
          <td className={`${TF} ${R}`}>{lei2(tRest)}</td>
          <td className={TF} />
        </tr>
      </tfoot>
    </Tabel>
  )
}

// ── situația financiară cu un partener (ca în Excel) ─────────────────────

/**
 * Un rând pe situație: valoare, factură, ce s-a încasat sau plătit (cu
 * documentele dedesubt), rest, vechime, stare. Jos, totalul.
 */
function Financiar({
  vm,
  party,
  partener,
  sits,
  deschide,
  go,
  cuJob,
  cuProiect,
  action,
}: Nav & {
  party: Side
  partener: string
  sits: Sit[]
  deschide: Deschide
  cuJob?: boolean
  cuProiect?: boolean
  action?: ReactNode
}) {
  const cl = party === 'client'
  const f = vm.fin(party, partener)
  const rows = [...sits].sort((a, b) => a.date.localeCompare(b.date) || a.nr - b.nr).map((s) => ({ s, r: vm.row(s) }))
  const cuCtr = rows.some((x) => x.s.contracte?.length)
  const cuGar = rows.some((x) => (x.r?.gar ?? 0) > 0)
  const sum = (g: (x: (typeof rows)[number]) => number) => r2(rows.reduce((a, x) => a + g(x), 0))
  const inainte = 3 + (cuGar ? 1 : 0) + 1 // coloanele dinaintea banilor
  const total = inainte + (cl ? 1 : 2) + 3
  return (
    <Tabel
      minW={cl ? 640 : 720}
      titlu={
        <>
          Situație financiară ·{' '}
          <button type="button" onClick={() => go({ t: 'partener', party, nume: partener })} className="text-accent-ink hover:underline">
            {partener}
          </button>
        </>
      }
      action={action}
      jos={
        (f.tot.dedRamas > 0 || f.avans > 0) && (
          <button
            type="button"
            onClick={() => go({ t: 'partener', party, nume: partener })}
            className="flex w-full flex-wrap gap-x-5 border-t border-line-2 bg-warn-bg px-4 py-2 text-left text-row font-semibold text-ink-1 hover:underline"
          >
            {f.tot.dedRamas > 0 && <span>De dedus: {lei2(f.tot.dedRamas)} lei</span>}
            {f.avans > 0 && <span>Avans: {lei2(f.avans)} lei</span>}
          </button>
        )
      }
    >
      <thead>
        <tr>
          <th className={TH1}>Situație</th>
          <th className={`${TH} text-left`}>Data</th>
          <th className={`${TH} text-right`}>Valoare</th>
          {cuGar && <th className={`${TH} text-right`}>Garanție</th>}
          <th className={`${TH} text-left`}>Factură</th>
          <th className={`${TH} text-right`}>{cl ? 'Încasat' : 'Plătit'}</th>
          {!cl && <th className={`${TH} text-right`}>Dedus</th>}
          <th className={`${TH} text-right`}>Rest</th>
          <th className={`${TH} text-right`}>Zile</th>
          <th className={`${TH} text-left`}>Stare</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={total} className="px-3 py-5 text-ink-3">
              Nicio situație
            </td>
          </tr>
        )}
        {rows.map(({ s, r }) => {
          const j = vm.jobs.get(s.jobId)!
          const st = stareSit(s, r)
          const zile = r && r.rest > 0 ? zileDe(s.facturaData ?? s.date) : null
          return [
            <tr key={s.id} onClick={() => deschide({ tip: 'sit', id: s.id })} className="group cursor-pointer hover:bg-paper-1 active:bg-paper-2">
              <td className={`${TD} ${C1}`}>
                <div className="max-w-[40vw] md:max-w-[300px]">
                <button type="button" className="flex max-w-full text-left font-semibold text-ink-1 hover:underline">
                  <span className="shrink-0 whitespace-pre text-accent-ink">S{s.nr}</span>
                  {cuJob && <span className="truncate whitespace-pre"> · {j.name}</span>}
                </button>
                {cuProiect && <span className="block truncate text-sub text-ink-3">{j.proiect}</span>}
                {cuCtr && !!s.contracte?.length && (
                  <span className="block truncate text-sub text-ink-3">Contract {s.contracte.map(ctrScurt).join(', ')}</span>
                )}
                </div>
              </td>
              <td className={`${TD} whitespace-nowrap tabular-nums text-ink-2`}>{zi(s.date)}</td>
              <td className={`${TD} ${R} font-semibold text-ink-1`}>{lei2(s.val)}</td>
              {cuGar && <td className={`${TD} ${R} text-ink-2`}>{r?.gar ? lei2(r.gar) : '–'}</td>}
              <td className={`${TD} whitespace-nowrap text-ink-2`}>
                {s.facturaNr ? (
                  <>
                    <span className="text-ink-1">{s.facturaNr}</span>
                    {s.facturaData && <span className="ml-1.5 tabular-nums text-ink-3">{zi(s.facturaData)}</span>}
                  </>
                ) : (
                  '–'
                )}
              </td>
              <td className={`${TD} ${R} text-ink-1`}>{r ? lei2(r.platit) : '–'}</td>
              {!cl && <td className={`${TD} ${R} text-ink-1`}>{r ? lei2(r.dedus) : '–'}</td>}
              <td className={`${TD} ${R} ${r && r.rest > 0 ? 'font-semibold text-ink-1' : 'text-ink-3'}`}>{r ? lei2(r.rest) : '–'}</td>
              <td className={`${TD} ${R} ${zile !== null && zile > 30 ? 'font-semibold text-neg' : 'text-ink-2'}`}>{zile ?? '–'}</td>
              <td className={`${TD} whitespace-nowrap`}>
                <StareBtn st={st} onClick={() => deschide({ tip: 'stare', id: s.id })} />
              </td>
            </tr>,
            ...(r?.din ?? []).map((d, i) => (
              <tr key={`${s.id}-${i}`} className="group text-sub text-ink-3">
                <td className={`${TD} ${C1} !py-1 pl-7`} colSpan={inainte}>
                  ↳ {d.text}
                  {d.camp === 'dedus' && ' · deducere'}
                </td>
                <td className={`${TD} ${R} !py-1`}>{d.camp === 'platit' ? lei2(d.v) : ''}</td>
                {!cl && <td className={`${TD} ${R} !py-1`}>{d.camp === 'dedus' ? lei2(d.v) : ''}</td>}
                <td className={`${TD} !py-1`} colSpan={3} />
              </tr>
            )),
          ]
        })}
      </tbody>
      {rows.length > 0 && (
        <tfoot>
          <tr>
            <td className={`${TF} sticky left-0`} colSpan={2}>
              Total
            </td>
            <td className={`${TF} ${R}`}>{lei2(sum((x) => x.s.val))}</td>
            {cuGar && <td className={`${TF} ${R}`}>{lei2(sum((x) => x.r?.gar ?? 0))}</td>}
            <td className={TF} />
            <td className={`${TF} ${R}`}>{lei2(sum((x) => x.r?.platit ?? 0))}</td>
            {!cl && <td className={`${TF} ${R}`}>{lei2(sum((x) => x.r?.dedus ?? 0))}</td>}
            <td className={`${TF} ${R}`}>{lei2(sum((x) => x.r?.rest ?? 0))}</td>
            <td className={TF} colSpan={2} />
          </tr>
        </tfoot>
      )}
    </Tabel>
  )
}

// ── proiectul ────────────────────────────────────────────────────────────

function Proiect({
  p,
  view,
  vm,
  go,
  ore,
  deschide,
  reload,
  onTracker,
}: Nav & {
  p: ProjectWithKpis
  view: Extract<View, { t: 'proiect' }>
  ore: Record<string, OreJob>
  deschide: Deschide
  reload: () => Promise<void>
  onTracker?: (projectId: string, jobId: string) => void
}) {
  const ids = p.jobs.map((j) => j.id)
  const idSet = new Set(ids)
  const t = vm.total(ids)
  const jobs = ids.map((id) => vm.jobs.get(id)).filter((j): j is JobInfo => !!j)
  const sel = view.job ? vm.jobs.get(view.job) : undefined
  const aleProiectului = vm.sits.filter((s) => idSet.has(s.jobId))
  const client = jobs[0]?.client ?? p.name
  const subs = [...new Map(aleProiectului.filter((s) => s.party === 'sub').map((s) => [s.partener.trim().toLowerCase(), s.partener])).values()]
  const warn = (x: number, text: string) => x > 0 && <span className="text-warn-pill">{compact(x)} {text}</span>
  const alege = (id: string) => go({ t: 'proiect', id: p.id, job: id, full: view.full })

  const panou = sel && (
    <JobPanel
      j={sel}
      vm={vm}
      go={go}
      ore={ore[sel.id] ?? null}
      deschide={deschide}
      reload={reload}
      full={!!view.full}
      setFull={(full) => go({ t: 'proiect', id: p.id, job: sel.id, full })}
      inchide={() => go({ t: 'proiect', id: p.id })}
      tracker={onTracker && sel.trackerId ? () => onTracker(p.id, sel.id) : undefined}
    />
  )

  return (
    <>
      <PageHeader title={titlu(p)} back={<BackLink label="Situații de lucrări" onClick={() => go({ t: 'top' })} />} />
      {!(sel && view.full) && (
        <Card className={sel ? 'hidden lg:block' : ''}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">
            <Cifra label="Produs" sub={warn(t.client.wip, 'în lucru')}>
              {val(t.client.produs)}
            </Cifra>
            <Cifra label="Subcontractori" sub={warn(t.sub.wip, 'în lucru')}>
              {val(t.sub.produs)}
            </Cifra>
            <Cifra
              label="De încasat"
              sub={
                <>
                  {t.client.n > 0 && nSit(t.client.n)}
                  {t.client.deFacturat > 0 && <> · {warn(t.client.deFacturat, 'de facturat')}</>}
                </>
              }
            >
              {k(t.client.rest)}
            </Cifra>
            <Cifra label="De plătit" sub={t.sub.n > 0 && nSit(t.sub.n)}>
              {k(t.sub.rest)}
            </Cifra>
          </div>
        </Card>
      )}

      {!sel ? (
        <>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((j) => (
              <JobBloc key={j.id} j={j} vm={vm} onClick={() => alege(j.id)} />
            ))}
          </div>
          <div className="mt-4 space-y-4">
            <Financiar vm={vm} go={go} party="client" partener={client} sits={aleProiectului.filter((s) => s.party === 'client')} deschide={deschide} cuJob />
            {subs.map((nume) => (
              <Financiar
                key={nume}
                vm={vm}
                go={go}
                party="sub"
                partener={nume}
                sits={aleProiectului.filter((s) => s.party === 'sub' && s.partener.trim().toLowerCase() === nume.trim().toLowerCase())}
                deschide={deschide}
                cuJob
              />
            ))}
          </div>
        </>
      ) : view.full ? (
        panou
      ) : (
        <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] xl:gap-5">
          <nav aria-label="Joburi" className="hidden max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-y-auto p-0.5 lg:sticky lg:top-4 lg:flex">
            {jobs.map((j) => (
              <JobBlocMic key={j.id} j={j} vm={vm} on={j.id === sel.id} onClick={() => alege(j.id)} />
            ))}
          </nav>
          <div className="min-w-0 motion-safe:animate-[cl-peek_.22s_ease-out]">{panou}</div>
        </div>
      )}
    </>
  )
}

/** Blocul unui job pe pagina proiectului: produs, subcontractor, în lucru. */
function JobBloc({ j, vm, onClick }: { j: JobInfo; vm: SitVM; onClick: () => void }) {
  const c = vm.cifre(j.id, 'client')!
  const s = vm.cifre(j.id, 'sub')
  return (
    <Card onClick={onClick}>
      <h3 className="truncate text-card font-semibold text-ink-1">{j.name}</h3>
      <div className="mt-1 flex min-h-[22px] flex-wrap gap-1.5">
        {j.sub && <Pill>{j.sub}</Pill>}
        {j.gata && <Pill tone="pos">✓ Finalizat</Pill>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Celula label="Produs" sub={<Sub x={c} party="client" />}>
          {val(c.produs)}
        </Celula>
        <Celula label="Subcontractor" sub={s ? <Sub x={s} party="sub" /> : undefined}>
          {s ? val(s.produs) : NIL}
        </Celula>
        <Celula
          label="În lucru"
          sub={
            <span className="mt-0.5 block min-h-[17px] text-sub text-ink-3 tabular-nums">{s && s.wip > 0 ? `${compact(s.wip)} la sub.` : ''}</span>
          }
        >
          {c.wip > 0 ? <span className="text-warn-pill">{k(c.wip)}</span> : <span className="text-ink-3">0 lei</span>}
        </Celula>
      </div>
      <div className="mt-3">
        <Bara x={c} />
      </div>
    </Card>
  )
}

/** Același bloc, mic, în coloana din stânga cât e deschis panoul unui job. */
function JobBlocMic({ j, vm, on, onClick }: { j: JobInfo; vm: SitVM; on: boolean; onClick: () => void }) {
  const c = vm.cifre(j.id, 'client')!
  const s = vm.cifre(j.id, 'sub')
  const rand = (label: string, v: ReactNode) => (
    <span className="flex items-baseline justify-between gap-2">
      <span className="text-sub text-ink-3">{label}</span>
      <span className="font-semibold tabular-nums text-ink-1">{v}</span>
    </span>
  )
  return (
    <button
      type="button"
      aria-current={on}
      onClick={onClick}
      className={`block w-full shrink-0 rounded-card border bg-paper-0 p-3.5 text-left shadow-e1 transition-transform active:scale-[0.985] ${
        on ? 'border-accent outline outline-2 outline-accent/30' : 'border-line-2 hover:border-line-3'
      }`}
    >
      <b className="line-clamp-2 text-row font-semibold leading-snug text-ink-1">{j.name}</b>
      {(j.sub || j.gata) && (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {j.sub && <Pill>{j.sub}</Pill>}
          {j.gata && <Pill tone="pos">✓ Finalizat</Pill>}
        </span>
      )}
      <span className="mt-2 flex flex-col gap-0.5 text-row">
        {rand('Produs', val(c.produs))}
        {rand('Subcontractor', s ? val(s.produs) : NIL)}
        {rand('În lucru', c.wip > 0 ? <span className="text-warn-pill">{k(c.wip)}</span> : <span className="font-medium text-ink-3">0 lei</span>)}
      </span>
      <span className="mt-2.5 block">
        <Bara x={c} />
      </span>
    </button>
  )
}

/** Buton doar cu iconiță (extinde, restrânge, ascunde panoul). */
function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-btn text-ink-2 hover:bg-paper-2 hover:text-ink-1 active:scale-95 active:bg-line-1 pointer-coarse:h-11 pointer-coarse:w-11"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}
const ICO_ASCUNDE = (
  <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M15 3v18" />
    <path d="m8 9 3 3-3 3" />
  </>
)
const ICO_EXTINDE = (
  <>
    <path d="M15 3h6v6" />
    <path d="M9 21H3v-6" />
    <path d="M21 3l-7 7" />
    <path d="M3 21l7-7" />
  </>
)
const ICO_RESTRANGE = (
  <>
    <path d="M4 14h6v6" />
    <path d="M20 10h-6V4" />
    <path d="M14 10l7-7" />
    <path d="M3 21l7-7" />
  </>
)

// ── jobul: tot ce ține de el, într-un panou ──────────────────────────────

function JobPanel({
  j,
  vm,
  go,
  ore,
  deschide,
  reload,
  full,
  setFull,
  inchide,
  tracker,
}: Nav & {
  j: JobInfo
  ore: OreJob | null
  deschide: Deschide
  reload: () => Promise<void>
  full: boolean
  setFull: (f: boolean) => void
  inchide: () => void
  /** deschide trackerul jobului, dacă are */
  tracker?: () => void
}) {
  const [parte, setParte] = useState<Side>('client')
  const sub = vm.cifre(j.id, 'sub')
  const parti: Side[] = sub ? ['client', 'sub'] : ['client']
  const side: Side = sub ? parte : 'client'
  const ale = (party: Side) => vm.sits.filter((s) => s.jobId === j.id && s.party === party)
  const nou = (party: Side) => deschide({ tip: 'nou', jobId: j.id, party })
  return (
    <div className="min-w-0 space-y-4">
      <section className="overflow-hidden rounded-card border border-line-2 bg-paper-0 shadow-e1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-2 py-2.5 pl-2 pr-4">
          <span className="flex items-center gap-0.5">
            <IconBtn label="Ascunde panoul" onClick={inchide}>
              {ICO_ASCUNDE}
            </IconBtn>
            <span className="hidden lg:block">
              <IconBtn label={full ? 'Restrânge' : 'Extinde pe toată pagina'} onClick={() => setFull(!full)}>
                {full ? ICO_RESTRANGE : ICO_EXTINDE}
              </IconBtn>
            </span>
          </span>
          <h2 className="min-w-0 text-[19px] font-bold leading-tight tracking-[-0.015em] text-ink-1">{j.name}</h2>
          {j.gata && <Pill tone="pos">✓ Finalizat</Pill>}
          {ore && ore.ore > 0 && (
            <Pill>
              {num(ore.ore)} ore manoperă proprie{ore.cost !== null ? ` · ${lei(ore.cost)}` : ''}
            </Pill>
          )}
          {tracker && (
            <button
              type="button"
              onClick={tracker}
              className="ml-auto h-9 rounded-btn border border-line-2 bg-paper-0 px-3 text-row font-semibold text-ink-2 hover:bg-paper-1 active:scale-[0.98]"
            >
              Tracker
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-row" style={{ minWidth: 660 }}>
            <thead>
              <tr>
                <th className={TH1}>Parte</th>
                <th className={`${TH} text-right`}>Contract</th>
                <th className={`${TH} text-right`}>Produs</th>
                <th className={`${TH} text-right`}>Măsurat</th>
                <th className={`${TH} text-right`}>În lucru</th>
                <th className={`${TH} text-right`}>Fără factură</th>
                <th className={`${TH} text-right`}>Rest</th>
                <th className={`${TH} text-right`}>Garanție</th>
              </tr>
            </thead>
            <tbody>
              {parti.map((party) => {
                const x = vm.cifre(j.id, party)!
                const nume = numeParte(j, party)
                return (
                  <tr key={party} className="group">
                    <td className={`${TD} ${C1} whitespace-nowrap`}>
                      <span className="block text-sub text-ink-3">{parteText(party)}</span>
                      <button type="button" onClick={() => go({ t: 'partener', party, nume })} className="font-semibold text-accent-ink hover:underline">
                        {nume}
                      </button>
                    </td>
                    <td className={`${TD} ${R} text-ink-2`}>{x.contract ? lei2(x.contract) : '–'}</td>
                    <td className={`${TD} ${R} font-semibold text-ink-1`}>{lei2(x.produs)}</td>
                    <td className={`${TD} ${R} text-ink-1`}>{lei2(x.masurat)}</td>
                    <td className={`${TD} ${R} ${x.wip > 0 ? 'font-semibold text-warn-pill' : 'text-ink-3'}`}>{lei2(x.wip)}</td>
                    <td className={`${TD} ${R} ${x.deFacturat > 0 ? 'font-semibold text-warn-pill' : 'text-ink-3'}`}>{lei2(x.deFacturat)}</td>
                    <td className={`${TD} ${R} ${x.rest > 0 ? 'font-semibold text-ink-1' : 'text-ink-3'}`}>{lei2(x.rest)}</td>
                    <td className={`${TD} text-right`}>
                      <Garantie key={vm.gar(j.id, party)} jobId={j.id} party={party} pct={vm.gar(j.id, party)} reload={reload} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {parti.map((party) => (
        <Financiar
          key={party}
          vm={vm}
          go={go}
          party={party}
          partener={numeParte(j, party)}
          sits={ale(party)}
          deschide={deschide}
          action={
            (vm.cifre(j.id, party)?.wip ?? 0) > 0 ? (
              <PrimaryButton onClick={() => nou(party)}>Situație nouă</PrimaryButton>
            ) : (
              <GhostButton onClick={() => nou(party)}>Situație nouă</GhostButton>
            )
          }
        />
      ))}

      {j.s && (
        <Matrice
          j={j}
          side={side}
          vm={vm}
          deschide={deschide}
          action={
            sub && (
              <SegmentedControl<Side>
                value={side}
                onChange={setParte}
                options={[
                  { value: 'client', label: `Beneficiar · ${j.client}` },
                  { value: 'sub', label: `Subcontractor · ${numeParte(j, 'sub')}` },
                ]}
              />
            )
          }
        />
      )}
    </div>
  )
}

/** Cantitățile jobului, pe situații: contract, fiecare situație, cumulat, rest, executat, în lucru. */
function Matrice({ j, side, vm, deschide, action }: { j: JobInfo; side: Side; vm: SitVM; deschide: Deschide; action: ReactNode }) {
  const s = j.s!
  const M = masOf(s, side)
  const x = vm.cifre(j.id, side)!
  const stari = new Map(vm.sits.filter((z) => z.jobId === j.id && z.party === side).map((z) => [z.id, z]))
  const linii = [
    ...linesOf(s, side).map((l) => ({
      id: l.id,
      adit: false,
      grup: l.cap ? titluCap(l.cap) : '',
      den: l.cap || !l.sub ? l.short : `${l.short} · ${l.sub}`,
      um: l.um,
      pret: l.pret[side],
      contract: l.cant,
      cum: masCum(s, side, l.id),
      exec: l.liber ? null : s.earned(side, l.id),
    })),
    ...(side === 'client'
      ? s.adit.map((a) => ({ id: a.id, adit: true, grup: 'Lucrări adiționale', den: a.label, um: a.um, pret: a.pu, contract: a.cant, cum: masAditCum(s, a.id), exec: s.aditExec(a.id) as number | null }))
      : []),
  ]
  const ctr = contract(s, side)
  const q = (v: number) => (v ? cant(v) : <span className="text-ink-4">·</span>)
  return (
    <Tabel titlu="Cantități pe situații" action={action} minW={640 + M.length * 76}>
      <thead>
        <tr>
          <th className={TH1}>{s.colLabel}</th>
          <th className={`${TH} text-left`}>UM</th>
          <th className={`${TH} text-right`}>Preț</th>
          <th className={`${TH} text-right`}>Contract</th>
          {M.map((m) => (
            <th key={m.id} className={`${TH} text-right`}>
              <button type="button" onClick={() => deschide({ tip: 'sit', id: m.id })} className="font-semibold text-accent-ink hover:underline">
                S{m.nr}
              </button>
              <span className="block font-medium normal-case tracking-normal tabular-nums">
                {zi(m.date_to).slice(0, 5)}
                {stari.get(m.id)?.stare !== 'semnata' && ' · ciornă'}
              </span>
            </th>
          ))}
          <th className={`${TH} text-right`}>Cumulat</th>
          <th className={`${TH} text-right`}>Rest</th>
          <th className={`${TH} text-right`}>Executat</th>
          <th className={`${TH} text-right`}>În lucru</th>
        </tr>
      </thead>
      <tbody>
        {linii.map((l, i) => {
          const wip = l.exec === null ? null : s.rq(Math.max(0, l.exec - l.cum))
          const cap = l.grup && l.grup !== linii[i - 1]?.grup
          return [
            cap && (
              <tr key={`c${l.grup}`}>
                <td className="sticky left-0 z-[5] border-b border-line-1 bg-paper-1 py-2 pl-4 pr-2 font-semibold text-ink-1">
                  <div className="w-[38vw] md:w-[190px] xl:w-[300px]">{l.grup}</div>
                </td>
                <td className="border-b border-line-1 bg-paper-1" colSpan={7 + M.length} />
              </tr>
            ),
            <tr key={`${l.adit ? 'a' : 'l'}${l.id}`} className="group hover:bg-paper-1">
              <td className={`${TD} ${C1} text-ink-1`}>
                <div className={`w-[38vw] md:w-[190px] xl:w-[300px] ${l.grup ? 'pl-3' : ''}`}>{l.den}</div>
              </td>
              <td className={`${TD} text-ink-3`}>{l.um}</td>
              <td className={`${TD} ${R} text-ink-2`}>{lei2(l.pret)}</td>
              <td className={`${TD} ${R} text-ink-2`}>{cant(l.contract)}</td>
              {M.map((m) => (
                <td key={m.id} className={`${TD} ${R} text-ink-1`}>
                  {q((l.adit ? m.adit[l.id] : m.lines[l.id]) ?? 0)}
                </td>
              ))}
              <td className={`${TD} ${R} font-semibold text-ink-1`}>{cant(l.cum)}</td>
              <td className={`${TD} ${R} text-ink-2`}>{cant(s.rq(l.contract - l.cum))}</td>
              <td className={`${TD} ${R} text-ink-2`}>{l.exec === null ? '–' : cant(l.exec)}</td>
              <td className={`${TD} ${R} ${wip ? 'font-semibold text-warn-pill' : 'text-ink-3'}`}>{wip === null ? '–' : cant(wip)}</td>
            </tr>,
          ]
        })}
      </tbody>
      <tfoot>
        <tr>
          <td className={`${TF} sticky left-0`} colSpan={3}>
            Valoare (lei, fără TVA)
          </td>
          <td className={`${TF} ${R}`}>{lei2(ctr)}</td>
          {M.map((m) => (
            <td key={m.id} className={`${TF} ${R}`}>
              {lei2(valMas(s, side, m))}
            </td>
          ))}
          <td className={`${TF} ${R}`}>{lei2(x.masurat)}</td>
          <td className={`${TF} ${R}`}>{lei2(r2(ctr - x.masurat))}</td>
          <td className={`${TF} ${R}`}>{lei2(valEarned(s, side))}</td>
          <td className={`${TF} ${R} ${x.wip > 0 ? 'text-warn-pill' : ''}`}>{lei2(x.wip)}</td>
        </tr>
      </tfoot>
    </Tabel>
  )
}

/** Garanția de bună execuție, procent pe job și parte. 0 unde nu e. */
function Garantie({ jobId, party, pct, reload }: { jobId: string; party: Side; pct: number; reload: () => Promise<void> }) {
  const [v, setV] = useState(String(pct).replace('.', ','))
  const [err, setErr] = useState(false)
  async function salveaza() {
    const n = toNum(v) || 0
    if (n < 0 || n > 100) return setErr(true)
    if (n === pct) return
    try {
      await setGarantie(jobId, party, n)
      await reload()
    } catch (e) {
      toast(mesaj(e))
    }
  }
  return (
    <span className="inline-flex flex-col items-end">
      <span className="inline-flex items-center gap-1 text-ink-3">
        <input
          inputMode="decimal"
          aria-label="Garanție, procent"
          aria-invalid={err}
          value={v}
          onChange={(e) => {
            setV(e.target.value)
            setErr(false)
          }}
          onBlur={() => void salveaza()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className={`w-[52px] rounded-chip border bg-paper-0 px-2 py-1 text-right text-row tabular-nums text-ink-1 outline-none focus:border-accent ${
            err ? 'border-neg' : 'border-line-3'
          }`}
        />
        %
      </span>
      {err && (
        <span role="alert" className="text-sub text-neg">
          între 0 și 100
        </span>
      )}
    </span>
  )
}

// ── partenerul: situația financiară întreagă ─────────────────────────────

function PartenerPage({
  party,
  nume,
  vm,
  go,
  deschide,
  reload,
}: Nav & { party: Side; nume: string; deschide: Deschide; reload: () => Promise<void> }) {
  const f = vm.fin(party, nume)
  const cl = party === 'client'
  const key = nume.trim().toLowerCase()
  const sits = vm.sits.filter((s) => s.party === party && s.partener.trim().toLowerCase() === key)
  const warn = (t: string | false) => t && <span className="text-warn-pill">{t}</span>
  const sterge = (id: string) =>
    void stergeMiscare(id)
      .then(reload)
      .catch((e) => toast(mesaj(e)))
  return (
    <>
      <PageHeader title={nume} pill={parteText(party)} back={<BackLink label="Situații de lucrări" onClick={() => go({ t: 'top' })} />} />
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
      <div className="mt-4 space-y-4">
        <Financiar vm={vm} go={go} party={party} partener={nume} sits={sits} deschide={deschide} cuJob cuProiect />
        <div className={`grid grid-cols-1 items-start gap-4 ${cl ? '' : 'xl:grid-cols-2'}`}>
          <Miscari
            titlu={cl ? 'Încasări' : 'Plăți'}
            cap="Document"
            gol={cl ? 'Nicio încasare' : 'Nicio plată'}
            rows={f.plati.map((m) => ({ id: m.id, data: m.data, text: m.document ?? '', suma: m.suma }))}
            sterge={sterge}
            action={<PrimaryButton onClick={() => deschide({ tip: 'plata', party, partener: nume })}>{cl ? 'Încasare nouă' : 'Plată nouă'}</PrimaryButton>}
          />
          {!cl && (
            <Miscari
              titlu="Deduceri"
              cap="Motiv"
              gol="Nicio deducere"
              rows={f.ded.map((m) => ({ id: m.id, data: m.data, text: m.document ?? '', suma: m.suma, ramas: m.ramas }))}
              cuRamas
              sterge={sterge}
              action={<GhostButton onClick={() => deschide({ tip: 'ded', partener: nume })}>Deducere nouă</GhostButton>}
            />
          )}
        </div>
      </div>
    </>
  )
}

function Miscari({
  titlu,
  cap,
  gol,
  rows,
  cuRamas,
  sterge,
  action,
}: {
  titlu: string
  cap: string
  gol: string
  rows: { id: string; data: string; text: string; suma: number; ramas?: number }[]
  cuRamas?: boolean
  sterge: (id: string) => void
  action: ReactNode
}) {
  const tot = r2(rows.reduce((a, m) => a + m.suma, 0))
  const ramas = r2(rows.reduce((a, m) => a + (m.ramas ?? 0), 0))
  return (
    <Tabel titlu={`${titlu} · ${rows.length}`} action={action} minW={cuRamas ? 520 : 420}>
      <thead>
        <tr>
          <th className={TH1}>Data</th>
          <th className={`${TH} text-left`}>{cap}</th>
          <th className={`${TH} text-right`}>Sumă</th>
          {cuRamas && <th className={`${TH} text-right`}>De dedus</th>}
          <th className={TH} />
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={cuRamas ? 5 : 4} className="px-3 py-5 text-ink-3">
              {gol}
            </td>
          </tr>
        )}
        {rows.map((m) => (
          <tr key={m.id} className="group hover:bg-paper-1">
            <td className={`${TD} ${C1} whitespace-nowrap tabular-nums text-ink-2`}>{zi(m.data)}</td>
            <td className={`${TD} text-ink-1`}>{m.text}</td>
            <td className={`${TD} ${R} ${cuRamas ? 'text-ink-2' : 'font-semibold text-ink-1'}`}>{lei2(m.suma)}</td>
            {cuRamas && <td className={`${TD} ${R} font-semibold ${m.ramas ? 'text-warn-pill' : 'text-ink-3'}`}>{lei2(m.ramas ?? 0)}</td>}
            <td className={`${TD} !py-1 text-right`}>
              <DangerButton label="✕" armedLabel="Sigur?" onConfirmed={() => sterge(m.id)} className="!px-2 !py-1" />
            </td>
          </tr>
        ))}
      </tbody>
      {rows.length > 0 && (
        <tfoot>
          <tr>
            <td className={`${TF} sticky left-0`} colSpan={2}>
              Total
            </td>
            <td className={`${TF} ${R}`}>{lei2(tot)}</td>
            {cuRamas && <td className={`${TF} ${R} ${ramas > 0 ? 'text-warn-pill' : ''}`}>{lei2(ramas)}</td>}
            <td className={TF} />
          </tr>
        </tfoot>
      )}
    </Tabel>
  )
}

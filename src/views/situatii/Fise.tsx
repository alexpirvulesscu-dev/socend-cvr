// Fișele din modulul „Situații": o situație de lucrări, situația nouă,
// plata, deducerea și aplicarea unei deduceri. Toate se deschid peste pagină.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DangerButton, GhostButton, Pill, PrimaryButton, SegmentedControl } from '../../components/ui'
import { toast } from '../../components/Toast'
import {
  addAlocare,
  addMiscare,
  addSitManual,
  addSitTracker,
  desemneazaSit,
  mesaj,
  semneazaSit,
  setFactura,
  stergeAlocare,
  stergeSit,
  type JobInfo,
  type SitVM,
} from '../../data/situatii'
import { docDinPnl, pnlPlatita, stadiu, stareSit, type Side, type Sit, type Stadiu as Pas } from '../../domain/sitfin'
import { linesOf, propunere, r2, titluCap } from '../../domain/situatii'
import { DocSituatie, printeazaDoc, type DocData } from './Document'
import { todayIso } from '../../data/projects'
import { num, toNum } from '../../lib/format'

export type FisaState =
  /** documentul situației */
  | { tip: 'sit'; id: string }
  /** starea și banii ei */
  | { tip: 'stare'; id: string }
  | { tip: 'nou'; jobId: string; party: Side }
  | { tip: 'plata'; party: Side; partener: string; sitId?: string }
  | { tip: 'ded'; partener: string }
  | { tip: 'aplica'; sitId: string }

export const zi = (iso: string) => `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
export const lei2 = (n: number) => num(n, 2)
export const parteText = (p: Side) => (p === 'client' ? 'Beneficiar' : 'Subcontractor')

const IN =
  'w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 py-2 text-row text-ink-1 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20'

function Camp({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sub text-ink-3">
      {label}
      {children}
    </label>
  )
}

function Cap({ sus, titlu, jos }: { sus: string; titlu: string; jos?: (string | false | undefined)[] }) {
  return (
    <div className="pr-10">
      <p className="text-sub text-ink-3">{sus}</p>
      <h2 className="mt-0.5 text-[19px] font-bold leading-tight tracking-[-0.015em] text-ink-1">{titlu}</h2>
      {jos?.filter(Boolean).map((t) => (
        <p key={t as string} className="mt-0.5 text-row text-ink-3">
          {t}
        </p>
      ))}
    </div>
  )
}

interface P {
  st: FisaState
  vm: SitVM
  set: (s: FisaState | null) => void
  reload: () => Promise<void>
}

export function Fisa(p: P) {
  const { st, set } = p
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && set(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [set])

  if (st.tip === 'sit') return <FisaDoc {...p} id={st.id} />

  let body: ReactNode = null
  if (st.tip === 'stare') body = <FisaStare {...p} id={st.id} />
  else if (st.tip === 'nou') body = <FisaNou {...p} jobId={st.jobId} party={st.party} />
  else if (st.tip === 'plata') body = <FisaMiscare {...p} kind="plata" party={st.party} partener={st.partener} sitId={st.sitId} />
  else if (st.tip === 'ded') body = <FisaMiscare {...p} kind="deducere" party="sub" partener={st.partener} />
  else body = <FisaAplica {...p} sitId={st.sitId} />

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim backdrop-blur-[6px] sm:items-center sm:p-4"
      onClick={() => set(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90dvh] w-full flex-col gap-[18px] overflow-y-auto rounded-t-[22px] bg-paper-0 p-6 shadow-e2 sm:max-w-[500px] sm:rounded-[22px]"
      >
        <button
          type="button"
          onClick={() => set(null)}
          aria-label="Închide"
          className="absolute right-4 top-4 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-segment text-ink-2 hover:text-ink-1"
        >
          ✕
        </button>
        {body}
      </div>
    </div>
  )
}

/** Rulează o scriere, reîncarcă datele și spune dacă a mers. */
function useLucru(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  async function run(f: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    try {
      await f()
      await reload()
      return true
    } catch (e) {
      toast(mesaj(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

// ── o situație ───────────────────────────────────────────────────────────

/** Documentul situației, singur pe pagină: antet, tabel pe capitole, total. */
function FisaDoc({ vm, set, id }: P & { id: string }) {
  const s = vm.sits.find((x) => x.id === id)
  const pagina = useRef<HTMLDivElement>(null)
  if (!s) return null
  const j = vm.jobs.get(s.jobId)!
  const mas = s.src === 'mas' ? j.s?.mas.find((m) => m.id === s.id) : undefined
  const doc: DocData = {
    side: s.party,
    nr: s.nr,
    date: s.date,
    proiect: j.s?.head.proiect || j.proiect,
    job: j.s?.head.job || j.name,
    client: j.s?.head.client || j.client,
    sub: s.party === 'sub' ? s.partener : (j.sub ?? ''),
    s: mas ? j.s : null,
    lines: mas?.lines ?? {},
    adit: mas?.adit ?? {},
    text: s.text ?? s.lucrari.map((l) => l.den).join('; '),
    val: s.val,
    contracte: s.contracte ?? [],
    ciorna: s.stare !== 'semnata',
  }
  const rotund =
    'flex h-[32px] w-[32px] items-center justify-center rounded-full border border-line-2 bg-paper-0 text-ink-2 shadow-e1 hover:text-ink-1 active:scale-95 pointer-coarse:h-11 pointer-coarse:w-11'
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-scrim backdrop-blur-[6px] sm:p-4" onClick={() => set(null)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Situația de ${s.party === 'client' ? 'lucrări' : 'plată'} nr. ${s.nr}`}
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-[940px] flex-col overflow-hidden bg-paper-2 shadow-e2 sm:rounded-[22px]"
      >
        <div className="absolute right-3 top-3 z-10 flex gap-1.5">
          <button
            type="button"
            aria-label="Printează"
            title="Printează"
            className={rotund}
            onClick={() => printeazaDoc(pagina.current, `Situație de ${s.party === 'client' ? 'lucrări' : 'plată'} nr. ${s.nr}`)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9V3h12v6" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <path d="M6 14h12v7H6z" />
            </svg>
          </button>
          <button type="button" aria-label="Închide" title="Închide" className={rotund} onClick={() => set(null)}>
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-5 pt-[54px] sm:px-6 sm:pb-7">
          <div className="mx-auto w-full min-w-[720px] max-w-[860px] border border-line-2 bg-paper-0 px-8 py-9 shadow-e1 sm:px-11 sm:py-12">
            <DocSituatie ref={pagina} d={doc} />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Starea și banii unei situații: de aici se semnează, se facturează, se plătește. */
function FisaStare({ vm, set, reload, id }: P & { id: string }) {
  const s = vm.sits.find((x) => x.id === id)
  const { busy, run } = useLucru(reload)
  const [err, setErr] = useState<string | null>(null)
  const [factura, setFacturaForm] = useState(false)
  if (!s) return <p className="text-row text-ink-3">Situația nu mai există.</p>
  const j = vm.jobs.get(s.jobId)!
  const cl = s.party === 'client'
  const f = vm.fin(s.party, s.partener)
  const r = s.stare === 'semnata' ? f.rows.find((x) => x.id === id) : undefined
  const st = stareSit(s, r)
  const pas: Pas = stadiu(s, r)
  const areBani = !!r && r.platit + r.dedus > 0
  // factura situației, așa cum o are P&L (doar citit)
  const pnl = r ? vm.pnl(s) : undefined
  const dinPnl = pnl && r && r.rest > 0 && pnlPlatita(pnl.f) && !pnl.inregistrata ? pnl.f : undefined
  const plata = () => set({ tip: 'plata', party: s.party, partener: s.partener, sitId: id })

  // Starea se schimbă de aici: fiecare pas face lucrul care duce la el.
  function schimba(p: Pas) {
    setErr(null)
    setFacturaForm(false)
    if (p === pas) return
    if (p === 'ciorna') {
      if (areBani) return setErr(`Are ${cl ? 'încasări' : 'plăți sau deduceri'} pe ea. Scoate-le întâi.`)
      void run(async () => {
        if (s!.facturaNr) await setFactura(s!, null, null)
        await desemneazaSit(s!)
      })
    } else if (p === 'semnata') {
      if (pas === 'ciorna') void run(() => semneazaSit(s!))
      else if (pas === 'platita') setErr(`E ${cl ? 'încasată' : 'plătită'}. Șterge ${cl ? 'încasarea' : 'plata'} din pagina partenerului.`)
      else void run(() => setFactura(s!, null, null))
    } else if (p === 'facturata') {
      if (pas === 'platita') setErr(`E deja ${cl ? 'încasată' : 'plătită'}.`)
      else setFacturaForm(true)
    } else if (pas === 'ciorna') void run(() => semneazaSit(s!)).then((ok) => ok && plata())
    else plata()
  }

  const areDed = !cl && f.ded.some((d) => d.ramas > 0)
  return (
    <>
      <Cap
        sus={`${parteText(s.party)} · ${s.partener}`}
        titlu={`Situația de ${cl ? 'lucrări' : 'plată'} nr. ${s.nr}`}
        jos={[`${j.proiect} · ${j.name}`, `Lucrări executate până la ${zi(s.date)}`]}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-sub text-ink-3">Stare</span>
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl<Pas>
            value={pas}
            onChange={schimba}
            options={[
              { value: 'ciorna', label: 'Ciornă' },
              { value: 'semnata', label: 'Semnată' },
              { value: 'facturata', label: 'Facturată' },
              { value: 'platita', label: cl ? 'Încasată' : 'Plătită' },
            ]}
          />
        </div>
        {err && (
          <p role="alert" className="text-row text-neg">
            {err}
          </p>
        )}
      </div>
      {factura && (
        <FormFactura
          s={s}
          busy={busy}
          salveaza={(nr, data) =>
            void run(async () => {
              if (pas === 'ciorna') await semneazaSit(s)
              await setFactura(s, nr, data)
            }).then((ok) => ok && setFacturaForm(false))
          }
        />
      )}
      <div className="flex flex-col items-start gap-1.5">
        {r && st.text === 'Parțial' && <Pill tone={st.tone}>{st.text}</Pill>}
        <p className="text-sub text-ink-3">{!r ? 'Valoare' : cl ? 'Rest de încasat' : 'Rest de plată'}</p>
        <Mare v={r ? r.rest : s.val} />
      </div>
      {r && (
        <dl className="divide-y divide-line-1 text-row">
          <Rand t="Valoare" v={lei2(r.val)} />
          {r.gar > 0 && <Rand t={`Garanție ${num(r.pct, 1)}%`} v={`−${lei2(r.gar)}`} />}
          {s.facturaNr && !factura && (
            <Rand t={`Factura ${s.facturaNr}${s.facturaData ? ` · ${zi(s.facturaData)}` : ''}`} v="" schimba={() => setFacturaForm(true)} />
          )}
          {pnl && <Rand t={`În P&L: ${pnl.f.status}${pnl.f.dataPlata ? ` · ${zi(pnl.f.dataPlata)}` : ''}`} v={lei2(pnl.f.suma)} />}
          {r.din.map((d, i) => (
            <Rand
              key={i}
              t={`${d.text}${d.camp === 'dedus' ? ' · deducere' : ''}`}
              v={`−${lei2(d.v)}`}
              scoate={d.camp === 'dedus' && d.aloc ? () => void run(() => stergeAlocare(d.aloc!)) : undefined}
            />
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <GhostButton onClick={() => set({ tip: 'sit', id })} className="mr-auto">
          Documentul
        </GhostButton>
        {!r && (
          <>
            <DangerButton label="Șterge" armedLabel="Sigur?" onConfirmed={() => void run(() => stergeSit(s)).then((ok) => ok && set(null))} />
            <PrimaryButton disabled={busy} onClick={() => schimba('semnata')}>
              Semnează
            </PrimaryButton>
          </>
        )}
        {r && r.rest > 0 && (
          <>
            {areDed && <GhostButton onClick={() => set({ tip: 'aplica', sitId: id })}>Aplică deducere</GhostButton>}
            {!s.facturaNr && !factura && <GhostButton onClick={() => schimba('facturata')}>Adaugă factura</GhostButton>}
            {dinPnl && (
              <GhostButton
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    addMiscare(
                      { party: s.party, partener: s.partener, kind: 'plata', data: dinPnl.dataPlata ?? todayIso(), document: docDinPnl(dinPnl), suma: dinPnl.suma },
                      { sit: s, suma: Math.min(dinPnl.suma, r.rest) }
                    )
                  )
                }
              >
                {cl ? 'Înregistrează încasarea din P&L' : 'Înregistrează plata din P&L'}
              </GhostButton>
            )}
            <PrimaryButton onClick={plata}>{cl ? 'Adaugă încasare' : 'Adaugă plată'}</PrimaryButton>
          </>
        )}
      </div>
    </>
  )
}

function FormFactura({ s, busy, salveaza }: { s: Sit; busy: boolean; salveaza: (nr: string, data: string) => void }) {
  const [nr, setNr] = useState(s.facturaNr ?? '')
  const [data, setData] = useState(s.facturaData ?? todayIso())
  const [lipsa, setLipsa] = useState(false)
  return (
    <div className="rounded-[12px] border border-line-2 bg-paper-1 p-3">
      <div className="grid grid-cols-2 gap-3">
        <Camp label="Factura nr.">
          <input
            autoFocus
            className={`${IN} ${lipsa ? '!border-neg' : ''}`}
            value={nr}
            aria-invalid={lipsa}
            onChange={(e) => {
              setNr(e.target.value)
              setLipsa(false)
            }}
          />
        </Camp>
        <Camp label="Data facturii">
          <input type="date" className={IN} value={data} onChange={(e) => setData(e.target.value)} />
        </Camp>
      </div>
      {lipsa && (
        <p role="alert" className="mt-2 text-row text-neg">
          Scrie numărul facturii.
        </p>
      )}
      <div className="mt-3 flex justify-end">
        <PrimaryButton disabled={busy} onClick={() => (nr.trim() ? salveaza(nr.trim(), data) : setLipsa(true))}>
          Salvează factura
        </PrimaryButton>
      </div>
    </div>
  )
}

function Mare({ v }: { v: number }) {
  return (
    <p className="text-[34px] font-bold leading-[1.05] tracking-[-0.03em] tabular-nums text-ink-1">
      {lei2(v)}
      <span className="ml-1.5 text-[15px] font-medium tracking-normal text-ink-3">lei</span>
    </p>
  )
}

function Rand({ t, v, scoate, schimba }: { t: string; v: string; scoate?: () => void; schimba?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="min-w-0 text-ink-2">{t}</dt>
      <dd className="flex shrink-0 items-center gap-2 font-semibold tabular-nums text-ink-1">
        {v}
        {schimba && (
          <button type="button" onClick={schimba} className="rounded-chip px-1.5 py-0.5 text-row font-semibold text-accent-ink hover:underline">
            Schimbă
          </button>
        )}
        {scoate && (
          <button type="button" onClick={scoate} aria-label="Scoate deducerea" className="rounded-chip px-1.5 py-0.5 text-ink-3 hover:bg-neg-bg hover:text-neg-pill">
            ✕
          </button>
        )}
      </dd>
    </div>
  )
}

// ── situația nouă ────────────────────────────────────────────────────────

function FisaNou({ vm, set, reload, jobId, party }: P & { jobId: string; party: Side }) {
  const j = vm.jobs.get(jobId)!
  const ale = useMemo(() => vm.sits.filter((s) => s.jobId === jobId && s.party === party), [vm, jobId, party])
  const nr = Math.max(0, ...ale.map((s) => s.nr)) + 1
  const partener = party === 'client' ? j.client : (j.sub ?? 'Subcontractor')
  const [date, setDate] = useState(todayIso())
  const { busy, run } = useLucru(reload)

  const cap = (
    <Cap sus={`${parteText(party)} · ${partener}`} titlu={`Situația de lucrări nr. ${nr}`} jos={[`${j.proiect} · ${j.name}`]} />
  )
  const data = (
    <Camp label="Lucrări executate până la">
      <input type="date" className={IN} value={date} onChange={(e) => setDate(e.target.value)} />
    </Camp>
  )
  const gata = (id: string) => set({ tip: 'stare', id })

  if (j.s && j.trackerId)
    return <NouTracker j={j} party={party} nr={nr} date={date} cap={cap} data={data} busy={busy} dupa={ale.length ? ale.reduce((a, s) => (s.date > a ? s.date : a), '') : null} salveaza={(x) => {
      let id = ''
      void run(async () => {
        id = await addSitTracker(j, { party, nr, date, ...x })
      }).then((ok) => ok && gata(id))
    }} />

  return <NouManual cap={cap} data={data} busy={busy} salveaza={(x) => {
    let id = ''
    void run(async () => {
      id = await addSitManual(jobId, { party, nr, date, ...x })
    }).then((ok) => ok && gata(id))
  }} />
}

function NouTracker({
  j,
  party,
  date,
  cap,
  data,
  busy,
  dupa,
  salveaza,
}: {
  j: JobInfo
  party: Side
  nr: number
  date: string
  cap: ReactNode
  data: ReactNode
  busy: boolean
  dupa: string | null
  salveaza: (x: { lines: Record<string, number>; adit: Record<string, number>; dupa: string | null }) => void
}) {
  const s = j.s!
  // tot ce e în lucru la data aleasă: executat minus ce s-a măsurat deja.
  // Ce e deja măsurat rămâne măsurat: o linie nu se propune niciodată cu minus.
  const prop = useMemo(() => propunere(s, party, date || todayIso()), [s, party, date])
  const rows = useMemo(() => {
    const l = linesOf(s, party).map((x) => ({
      key: `l|${x.id}`,
      id: x.id,
      adit: false,
      grup: x.cap ? titluCap(x.cap) : '',
      den: x.cap ? (x.nume ?? x.den) : x.den,
      um: x.um,
      pret: x.pret[party],
      q: Math.max(0, prop.lines[x.id] ?? 0),
    }))
    const a =
      party === 'client'
        ? s.adit.map((x) => ({ key: `a|${x.id}`, id: x.id, adit: true, grup: 'Lucrări adiționale', den: x.label, um: x.um, pret: x.pu, q: Math.max(0, prop.adit[x.id] ?? 0) }))
        : []
    return [...l, ...a]
  }, [s, party, prop])
  const [scris, setScris] = useState<Record<string, string>>({})
  const [toate, setToate] = useState(false)
  useEffect(() => {
    setScris({})
  }, [date])

  const q = (r: (typeof rows)[number]) => (r.key in scris ? toNum(scris[r.key]) || 0 : r.q)
  const total = r2(rows.reduce((a, r) => a + r2(q(r) * r.pret), 0))
  const cuCeva = rows.filter((r) => r.q !== 0)
  const arat = toate || cuCeva.length === 0 ? rows : rows.filter((r) => r.q !== 0 || r.key in scris)

  function ok() {
    const lines: Record<string, number> = {}
    const adit: Record<string, number> = {}
    for (const r of rows) {
      const v = s.rq(q(r))
      if (v) (r.adit ? adit : lines)[r.id] = v
    }
    salveaza({ lines, adit, dupa })
  }

  return (
    <>
      {cap}
      {data}
      <ul className="divide-y divide-line-1 border-t border-line-1">
        {arat.map((r, i) => (
          <li key={r.key} className="py-2.5 text-row">
            {r.grup && r.grup !== arat[i - 1]?.grup && <p className="-mx-1 mb-2 rounded-chip bg-paper-1 px-2 py-1 font-semibold text-ink-1">{r.grup}</p>}
            <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-ink-1">
              {r.den}
              <span className="block text-sub text-ink-3 tabular-nums">
                {r.q ? `${num(r.q, 2)} ${r.um} în lucru` : `${r.um} × ${lei2(r.pret)}`}
              </span>
            </span>
            <input
              inputMode="decimal"
              aria-label={`Cantitate ${r.den}`}
              className={`${IN} !w-[86px] shrink-0 !px-2.5 !py-1.5 text-right tabular-nums`}
              value={r.key in scris ? scris[r.key] : r.q ? String(r.q).replace('.', ',') : ''}
              placeholder="0"
              onChange={(e) => setScris((m) => ({ ...m, [r.key]: e.target.value }))}
            />
            </div>
          </li>
        ))}
      </ul>
      {!toate && cuCeva.length > 0 && cuCeva.length < rows.length && (
        <button type="button" onClick={() => setToate(true)} className="self-start text-row font-semibold text-accent-ink hover:underline">
          Toate liniile
        </button>
      )}
      <div className="flex items-baseline justify-between">
        <span className="text-row text-ink-2">Total</span>
        <span className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">{lei2(total)} lei</span>
      </div>
      <div className="flex justify-end">
        <PrimaryButton disabled={busy || !date || total === 0} onClick={ok}>
          Salvează
        </PrimaryButton>
      </div>
    </>
  )
}

function NouManual({
  cap,
  data,
  busy,
  salveaza,
}: {
  cap: ReactNode
  data: ReactNode
  busy: boolean
  salveaza: (x: { lucrari: string; valoare: number }) => void
}) {
  const [val, setVal] = useState('')
  const [lucrari, setLucrari] = useState('')
  const v = r2(toNum(val) || 0)
  return (
    <>
      {cap}
      <div className="grid grid-cols-2 gap-3">
        {data}
        <Camp label="Valoare, lei">
          <input inputMode="decimal" className={`${IN} tabular-nums`} value={val} onChange={(e) => setVal(e.target.value)} />
        </Camp>
      </div>
      <Camp label="Lucrări">
        <input className={IN} value={lucrari} onChange={(e) => setLucrari(e.target.value)} />
      </Camp>
      <div className="flex justify-end">
        <PrimaryButton disabled={busy || !(v > 0)} onClick={() => salveaza({ lucrari: lucrari.trim(), valoare: v })}>
          Salvează
        </PrimaryButton>
      </div>
    </>
  )
}

// ── plată, încasare, deducere ────────────────────────────────────────────

function FisaMiscare({
  vm,
  set,
  reload,
  kind,
  party,
  partener,
  sitId,
}: P & { kind: 'plata' | 'deducere'; party: Side; partener: string; sitId?: string }) {
  const s = sitId ? vm.sits.find((x) => x.id === sitId) : undefined
  const r = s ? vm.row(s) : undefined
  const [date, setDate] = useState(todayIso())
  const [suma, setSuma] = useState(r ? String(r.rest).replace('.', ',') : '')
  const [doc, setDoc] = useState('')
  const { busy, run } = useLucru(reload)
  const v = r2(toNum(suma) || 0)
  const cl = party === 'client'
  const titlu = kind === 'deducere' ? 'Deducere' : cl ? 'Încasare' : 'Plată'
  const j = s ? vm.jobs.get(s.jobId) : undefined

  function ok() {
    void run(() =>
      addMiscare(
        { party, partener, kind, data: date, document: doc.trim() || null, suma: v },
        s && r ? { sit: s, suma: Math.min(v, r.rest) } : undefined
      )
    ).then((ok) => ok && set(s ? { tip: 'stare', id: s.id } : null))
  }

  return (
    <>
      <Cap sus={partener} titlu={titlu} jos={[s && j && `${j.name} · Situația de lucrări nr. ${s.nr}`]} />
      <div className="grid grid-cols-2 gap-3">
        <Camp label="Data">
          <input type="date" className={IN} value={date} onChange={(e) => setDate(e.target.value)} />
        </Camp>
        <Camp label="Sumă, lei">
          <input inputMode="decimal" className={`${IN} tabular-nums`} value={suma} onChange={(e) => setSuma(e.target.value)} />
        </Camp>
      </div>
      <Camp label={kind === 'deducere' ? 'Motiv' : 'Document'}>
        <input
          className={IN}
          value={doc}
          placeholder={kind === 'deducere' ? 'Salarii decembrie' : 'Factura'}
          onChange={(e) => setDoc(e.target.value)}
        />
      </Camp>
      <div className="flex justify-end">
        <PrimaryButton disabled={busy || !date || !(v > 0)} onClick={ok}>
          Salvează
        </PrimaryButton>
      </div>
    </>
  )
}

function FisaAplica({ vm, set, reload, sitId }: P & { sitId: string }) {
  const s = vm.sits.find((x) => x.id === sitId)
  const { busy, run } = useLucru(reload)
  if (!s) return null
  const f = vm.fin(s.party, s.partener)
  const r = f.rows.find((x) => x.id === sitId)
  const j = vm.jobs.get(s.jobId)!
  const rest = r?.rest ?? 0
  return (
    <>
      <Cap
        sus={`${s.partener} · ${j.name} · Situația nr. ${s.nr}`}
        titlu="Aplică deducere"
        jos={[`Rest de plată ${lei2(rest)} lei`]}
      />
      <div className="flex flex-col gap-2">
        {f.ded
          .filter((d) => d.ramas > 0)
          .map((d) => (
            <button
              key={d.id}
              type="button"
              disabled={busy || rest <= 0}
              onClick={() =>
                void run(() => addAlocare(d.id, s, Math.min(d.ramas, rest))).then((ok) => ok && set({ tip: 'stare', id: sitId }))
              }
              className="flex items-center justify-between gap-3 rounded-[12px] border border-line-2 bg-paper-0 px-3.5 py-3 text-left text-row transition-colors hover:border-accent hover:bg-accent-soft"
            >
              <span className="min-w-0">
                <span className="block font-semibold text-ink-1">{d.document || 'Deducere'}</span>
                <span className="block text-sub text-ink-3 tabular-nums">
                  {zi(d.data)} · {lei2(d.ramas)} de dedus
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-ink-1">−{lei2(Math.min(d.ramas, rest))}</span>
            </button>
          ))}
      </div>
      <div className="flex justify-end">
        <GhostButton onClick={() => set({ tip: 'stare', id: sitId })}>Înapoi</GhostButton>
      </div>
    </>
  )
}

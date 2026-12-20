// Trackerul „Galerie" (primul: reabilitarea galeriei de cabluri, CHE Vidraru, 0051).
// Două numărători paralele, ca în fișierul lui Alex:
//  1. Trackerul: pe fiecare lucrare plătibilă, cât s-a executat pe zile (l|lucrare, x|rând adăugat).
//     Executatul poate trece peste cantitatea din ofertă.
//  2. Harta: pe fiecare secțiune (odihnă) și lucrare, cât e făcut până azi (m|odihnă|cheie)
//     și ziua în care e gata (g|odihnă|cheie). Sub hartă, cele două totaluri se compară.
// Progresul se numără: lucrări terminate / lucrări cu cantitate.
import { doneKey } from './pozitii'
import { r3, type Adit, type Measurement, type Payment, type Side, type SitModel } from './situatii'
import type { Stare } from './tracker'
import { lastDay, listSt, tot, type Values } from './trackerV2'

export interface GCap {
  id: string
  label: string
  /** numele scurt, pentru filtrul hărții; fără el capitolul nu are filtru */
  short?: string
}

export interface GLinie {
  id: string
  cap: string
  label: string
  um: string
  /** cantitatea din ofertă (se poate schimba din grilă) */
  q: number
  /** pe ce secțiuni apare pe hartă: toate, doar acestea, sau deloc */
  unde: 'all' | number[] | null
}

/** O linie din situația unei părți: cantitatea și valoarea din contract, legată (sau nu) de o lucrare din tracker. */
export interface GSitLine {
  id: string
  cap: string
  /** denumirea; fără ea, cea a lucrării din tracker */
  den?: string
  um: string
  q: number
  /** valoarea din contract, lei fără TVA */
  val: number
  /** lucrarea din tracker (id din `linii`); fără ea, linia se măsoară doar de mână */
  t?: string
}

export interface GConfig {
  titlu: string
  start: string
  sub: string
  /** pentru situații */
  client?: string
  proiect?: string
  job?: string
  contractSub?: string
  semnaturi?: { sub: string; socend: string[]; adc: string }
  /** capitolele din situații care nu sunt în tracker (IX. Transport și logistică) */
  sitCaps?: GCap[]
  sit?: Record<Side, GSitLine[]>
  caps: GCap[]
  linii: GLinie[]
  /** câte secțiuni (odihne) are galeria */
  sectiuni: number
  /** secțiunea care e tunelul orizontal */
  tunel?: number
}

export interface GTask {
  key: string
  cap: string
  label: string
  um: string
  /** 0 = fără cantitate (nu intră în progres) */
  cant: number
  unde: GLinie['unde']
  linie?: GLinie
  adit?: Adit
}

export interface GSec {
  i: number
  id: string
  name: string
  sub: string
}

const EPS = 1e-6

export const lKey = (id: string) => `l|${id}`
export const xKey = (id: string) => `x|${id}`
export const mKey = (sec: string, key: string) => `m|${sec}|${key}`
export const gKey = (sec: string, key: string) => `g|${sec}|${key}`
/** Rândurile grilei (fără cele ale hărții). */
export const isGridKey = (k: string) => k.startsWith('l|') || k.startsWith('x|')

/** Lucrările, în ordinea capitolelor: cele din ofertă, apoi cele adăugate de om în capitol. */
export function tasks(cfg: GConfig, adit: Adit[]): GTask[] {
  const caps = new Set(cfg.caps.map((c) => c.id))
  const last = cfg.caps[cfg.caps.length - 1]?.id ?? ''
  const base: GTask[] = cfg.linii.map((l) => ({ key: lKey(l.id), cap: l.cap, label: l.label, um: l.um, cant: l.q, unde: l.unde, linie: l }))
  const extra: GTask[] = adit.map((a) => ({
    key: xKey(a.id),
    cap: a.section && caps.has(a.section) ? a.section : last,
    label: a.label,
    um: a.um,
    cant: a.cant,
    unde: 'all',
    adit: a,
  }))
  const ord = new Map(cfg.caps.map((c, i) => [c.id, i]))
  return [...cfg.caps.flatMap((c) => [...base.filter((t) => t.cap === c.id), ...extra.filter((t) => t.cap === c.id)])].sort(
    (a, b) => (ord.get(a.cap) ?? 0) - (ord.get(b.cap) ?? 0)
  )
}

export function secs(cfg: GConfig): GSec[] {
  return Array.from({ length: cfg.sectiuni }, (_, i) => ({
    i,
    id: `o${i}`,
    name: `Odihnă ${i}-${i + 1}`,
    sub: i === cfg.tunel ? 'tunel orizontal' : '',
  }))
}

export const onSec = (t: GTask, i: number) => t.unde === 'all' || (Array.isArray(t.unde) && t.unde.includes(i))
export const secTasks = (ts: GTask[], s: GSec, cap?: string | null) => ts.filter((t) => onSec(t, s.i) && (!cap || t.cap === cap))

export const isDone = (v: Values, t: GTask) => t.cant > 0 && tot(v, t.key) >= t.cant - EPS
export const counted = (ts: GTask[]) => ts.filter((t) => t.cant > 0)
export const over = (v: Values, t: GTask) => t.cant > 0 && tot(v, t.key) > t.cant + EPS

export function progres(v: Values, ts: GTask[]): { d: number; n: number; p: number } {
  const c = counted(ts)
  const d = c.filter((t) => isDone(v, t)).length
  return { d, n: c.length, p: c.length ? d / c.length : 0 }
}

/** Pe hartă: cât e făcut pe secțiune și ziua în care e gata ('' = nu e gata). */
export function mq(v: Values, s: GSec, t: GTask): { q: number; done: string } {
  return { q: tot(v, mKey(s.id, t.key)), done: lastDay(v, gKey(s.id, t.key)) }
}

export function mSt(v: Values, s: GSec, t: GTask): Stare {
  const c = mq(v, s, t)
  return c.done ? 'done' : c.q > 0 ? 'ip' : 'ns'
}

export const secSt = (v: Values, ts: GTask[], s: GSec, cap?: string | null): Stare =>
  listSt(secTasks(ts, s, cap).map((t) => mSt(v, s, t)))
export const secDone = (v: Values, ts: GTask[], s: GSec) => secTasks(ts, s).filter((t) => mq(v, s, t).done).length

/** Totalul unei lucrări de pe toate secțiunile hărții. */
export function mapTot(v: Values, t: GTask, ss: GSec[]): number {
  return Math.round(ss.reduce((a, s) => a + (onSec(t, s.i) ? mq(v, s, t).q : 0), 0) * 100) / 100
}

// ── Situații de lucrări ──────────────────────────────────────────────────

/** Beneficiarul și subcontractorul au liste diferite: fiecare linie e doar a părții ei. */
export function sitOf(cfg: GConfig, v: Values, adit: Adit[], mas: Measurement[], plati: Payment[]): SitModel {
  const sit = cfg.sit ?? { client: [], sub: [] }
  const capLabel = new Map([...cfg.caps, ...(cfg.sitCaps ?? [])].map((c) => [c.id, c.label]))
  const lin = new Map(cfg.linii.map((l) => [l.id, l]))
  const all = (['client', 'sub'] as Side[]).flatMap((side) => sit[side].map((l) => ({ side, l })))
  const byId = new Map(all.map((x) => [x.l.id, x.l]))
  return {
    head: {
      proiect: cfg.proiect ?? '',
      job: cfg.job ?? cfg.titlu,
      client: cfg.client ?? '',
      sub: cfg.sub,
      start: cfg.start,
      semnaturi: cfg.semnaturi ?? { sub: '', socend: [], adc: '' },
    },
    colLabel: 'Lucrare',
    lines: all.map(({ side, l }) => {
      const den = l.den ?? lin.get(l.t ?? '')?.label ?? l.id
      const pu = l.q ? l.val / l.q : 0
      return {
        id: l.id,
        short: den,
        sub: `Cap. ${l.cap}`,
        cap: { nr: l.cap, nume: capLabel.get(l.cap) ?? '' },
        nume: den,
        den: `${den} (${capLabel.get(l.cap) ?? l.cap})`,
        um: l.um,
        cant: l.q,
        pret: { client: side === 'client' ? pu : 0, sub: side === 'sub' ? pu : 0 },
        ctr: side === 'sub' ? cfg.contractSub : undefined,
        doar: side,
        liber: !l.t || !lin.has(l.t),
      }
    }),
    earned: (_side, id, asOf) => {
      const t = byId.get(id)?.t
      return t && lin.has(t) ? doneKey(v, lKey(t), asOf) : 0
    },
    adit,
    aditExec: (id, asOf) => doneKey(v, xKey(id), asOf),
    mas,
    plati,
    rq: r3,
    step: 0.01,
    nimicClient: 'Nimic nou de măsurat.',
    manualClient: true,
  }
}

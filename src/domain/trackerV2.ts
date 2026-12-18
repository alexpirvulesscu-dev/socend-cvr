// Trackerul v2 (Peștișani, 08.12.2026): o grilă tip foaie colectivă.
// Un rând = o lucrare pe o secțiune; o celulă = cât s-a executat într-o zi.
// Totul se numără din celule: un rând e gata când executat ≥ cantitate.
//
// Regulile (handoff „Tracker Peștișani v2"):
//  · cantitatea unui rând de secțiune = lungimea secțiunii, în ml
//  · totalul unui rând nu trece niciodată de cantitate
//  · progresul de sus se NUMĂRĂ (lucrări gata / toate lucrările), nu se ponderează
//  · sudura pe echipe și lucrările adiționale nu intră în progres
//  · graficul: zile lucrătoare Lu–Vi, fiecare lucrare după cea dinainte
import type { Segment, Stare, TrackerConfig } from './tracker'

export interface PointV2 {
  id: string
  code: string
  name: string
  location: string | null
  at_pt: string | null
  status: Stare
  note: string | null
  sort_order: number
  updated_at: string
}

export interface ExtraRow {
  id: string
  grp: 'sud' | 'adi'
  label: string
  um: string
  /** gol = fără cantitate țintă: orice număr pe zi, nu intră în progres */
  cant: number | null
  custom: boolean
  sort_order: number
  /** secțiunea din grilă în care stă (cod de secțiune sau „pts"); gol = grupul ei (0049) */
  section?: string | null
}

export interface Cell {
  row_key: string
  /** gol = „Executat anterior" */
  work_date: string | null
  qty: number
}

export interface PlanRow {
  row_key: string
  people: number
  days: number
  start_date: string | null
  after_key: string | null
}

export type RowKind = 'w' | 'p' | 'x'

export interface Row {
  key: string
  kind: RowKind
  label: string
  /** „VJ58-VJ59 · Refacere (la gata)", pentru mesaje */
  full: string
  um: string
  cant: number | null
  group: string
  seg?: Segment
  stage?: string
  point?: PointV2
  extra?: ExtraRow
}

export interface Group {
  id: string
  kind: 'seg' | 'pts' | 'x'
  name: string
  sub?: string
  seg?: Segment
  rows: Row[]
}

export interface Model {
  rows: Row[]
  byKey: Map<string, Row>
  groups: Group[]
  /** rândurile care intră în progres și în grafic (secțiuni + cămine) */
  tasks: Row[]
}

/** Executatul unui rând: ce era înainte de tracker + metrii pe zile. */
export interface RowVal {
  ant: number
  d: Record<string, number>
}
export type Values = Map<string, RowVal>

const EPS = 1e-6

export const SEP_POINTS = 'Cămine și lucrări separate'
export const GRP_LABEL = { sud: 'Sudură țeavă PEHD', adi: 'Lucrări adiționale' } as const

export function wKey(seg: string, stage: string): string {
  return `w|${seg}|${stage}`
}

/** „VJ38-VJ39 (1/2)" */
export function segName(s: Pick<Segment, 'from_pt' | 'to_pt' | 'part' | 'parts'>): string {
  return `${s.from_pt}-${s.to_pt}` + (s.parts > 1 ? ` (${s.part + 1}/${s.parts})` : '')
}

/** Numele secțiunii pe ecran: „VJ38-VJ39 (1/2)" sau „Secțiunea 3". */
export function segTitle(cfg: TrackerConfig, s: Segment): string {
  return cfg.numbered ? `Secțiunea ${s.sort_order}` : segName(s)
}

/** „Perete bloc → cămin CT1" */
export const segRoute = (s: Pick<Segment, 'from_pt' | 'to_pt'>) => `${s.from_pt} → ${s.to_pt}`

/** O secțiune fără lungime: lucrările ei se bifează (1 = gata) până se măsoară. */
export const measured = (s: Pick<Segment, 'length_m'>) => Number(s.length_m) > 0

export function stageLabel(cfg: TrackerConfig, id: string): string {
  return cfg.stages.find((s) => s.id === id)?.label ?? id
}

export function stagesOf(cfg: TrackerConfig, kind: string): string[] {
  return cfg.stagesByType[kind] ?? []
}

/** Rândurile grilei, în ordinea de pe ecran: secțiunile, căminele, apoi rândurile zilnice. */
export function buildModel(
  cfg: TrackerConfig,
  segments: Segment[],
  points: PointV2[],
  extras: ExtraRow[]
): Model {
  const rows: Row[] = []
  const groups: Group[] = []
  const typeShort = (k: string) => cfg.types.find((t) => t.id === k)?.short ?? k

  for (const s of segments) {
    const g: Group = {
      id: s.code,
      kind: 'seg',
      name: segTitle(cfg, s),
      sub: cfg.numbered ? segRoute(s) : typeShort(s.kind),
      seg: s,
      rows: [],
    }
    const m = measured(s)
    for (const st of stagesOf(cfg, s.kind)) {
      const label = stageLabel(cfg, st)
      g.rows.push({
        key: wKey(s.code, st),
        kind: 'w',
        label,
        full: `${g.name} · ${label}`,
        um: m ? 'ml' : 'buc',
        cant: m ? Number(s.length_m) : 1,
        group: g.id,
        seg: s,
        stage: st,
      })
    }
    groups.push(g)
  }

  const gp: Group = { id: 'pts', kind: 'pts', name: cfg.ptsLabel ?? SEP_POINTS, rows: [] }
  for (const p of points) {
    gp.rows.push({ key: `p|${p.code}`, kind: 'p', label: p.name, full: p.name, um: 'buc', cant: 1, group: 'pts', point: p })
  }
  if (gp.rows.length) groups.push(gp)

  for (const grp of ['sud', 'adi'] as const) {
    const g: Group = { id: grp, kind: 'x', name: GRP_LABEL[grp], rows: [] }
    for (const x of extras.filter((e) => e.grp === grp).sort((a, b) => a.sort_order - b.sort_order)) {
      g.rows.push({
        key: `x|${x.id}`,
        kind: 'x',
        label: x.label,
        full: x.label,
        um: x.um,
        cant: x.cant,
        group: grp,
        extra: x,
      })
    }
    groups.push(g)
  }

  for (const g of groups) rows.push(...g.rows)
  return {
    rows,
    byKey: new Map(rows.map((r) => [r.key, r])),
    groups,
    tasks: rows.filter((r) => r.kind !== 'x'),
  }
}

/**
 * Celulele unui rând după ce secțiunea primește lungimea `nou` (era `vechi`; 0 = nemăsurată, rândul = 1 bifă).
 * Ce era gata rămâne gata; ce trece de noua lungime se micșorează; metrii lucrați rămân metri.
 */
export function fitCells(cells: Cell[], vechi: number, nou: number): Cell[] {
  const t = r2c(cells.reduce((a, c) => a + Number(c.qty), 0))
  if (t <= 0) return cells
  const cap0 = vechi > 0 ? vechi : 1
  const gata = t >= cap0 - EPS
  const tinta = gata ? nou : vechi > 0 ? Math.min(t, nou) : r2c(t * nou)
  if (Math.abs(tinta - t) < EPS) return cells
  const k = tinta / t
  const out = cells.map((c) => ({ ...c, qty: r2c(Number(c.qty) * k) }))
  // restul de la rotunjire merge în ultima zi (sau în „Executat anterior")
  const last = out.reduce((b, c, i) => ((c.work_date ?? '') >= (out[b].work_date ?? '') ? i : b), 0)
  out[last] = { ...out[last], qty: r2c(out[last].qty + tinta - out.reduce((a, c) => a + c.qty, 0)) }
  return out.filter((c) => c.qty > 0)
}
const r2c = (x: number) => Math.round(x * 100) / 100

export function valuesOf(cells: Cell[]): Values {
  const v: Values = new Map()
  for (const c of cells) {
    const cur = v.get(c.row_key) ?? { ant: 0, d: {} }
    if (c.work_date) cur.d[c.work_date] = (cur.d[c.work_date] ?? 0) + Number(c.qty)
    else cur.ant += Number(c.qty)
    v.set(c.row_key, cur)
  }
  return v
}

const ZERO: RowVal = { ant: 0, d: {} }
export const valOf = (v: Values, key: string): RowVal => v.get(key) ?? ZERO

export function tot(v: Values, key: string): number {
  const x = valOf(v, key)
  let t = x.ant
  for (const d in x.d) t += x.d[d]
  return t
}

export function lastDay(v: Values, key: string): string {
  let m = ''
  for (const d in valOf(v, key).d) if (d > m) m = d
  return m
}

/** Gata = executat ≥ cantitate. Rândurile fără cantitate nu sunt niciodată „gata". */
export function isDoneRow(v: Values, r: Row): boolean {
  return r.cant !== null && tot(v, r.key) >= r.cant - EPS
}

/** În lucru = ceva executat, dar nu tot; la cămine și steagul „În lucru" din Hartă. */
export function rowSt(v: Values, r: Row): Stare {
  if (isDoneRow(v, r)) return 'done'
  if (tot(v, r.key) > 0 || r.point?.status === 'ip') return 'ip'
  return 'ns'
}

export function listSt(l: Stare[]): Stare {
  if (l.length && l.every((x) => x === 'done')) return 'done'
  return l.some((x) => x !== 'ns') ? 'ip' : 'ns'
}

export function groupSt(v: Values, g: Group): Stare {
  return listSt(g.rows.map((r) => rowSt(v, r)))
}

/** % executat pe rând = executat / cantitate. */
export function rowPct(v: Values, r: Row): number {
  return r.cant ? Math.min(1, tot(v, r.key) / r.cant) : 0
}

/** % secțiune = ml executați pe lucrările ei / (lungime × număr de lucrări). */
export function segPct(v: Values, g: Group): number {
  const cap = g.rows.reduce((t, r) => t + (r.cant ?? 0), 0)
  if (!cap) return 0
  return g.rows.reduce((t, r) => t + Math.min(r.cant ?? 0, tot(v, r.key)), 0) / cap
}

/** Progresul de sus: lucrări gata / toate lucrările (secțiuni + cămine). */
export function progress(v: Values, m: Model): { done: number; n: number; pct: number } {
  const n = m.tasks.length
  const done = m.tasks.filter((r) => isDoneRow(v, r)).length
  return { done, n, pct: n ? done / n : 0 }
}

/**
 * Verifică o celulă înainte de salvare. `date` gol = „Executat anterior".
 * Întoarce mesajul de afișat sau null dacă valoarea e bună.
 */
export function checkCell(v: Values, r: Row, date: string | null, n: number): string | null {
  if (!(n >= 0) || !Number.isFinite(n)) return 'Scrie un număr, de exemplu 12,5.'
  if (r.kind === 'p' && n !== 0 && n !== 1) return 'Scrie 1 în ziua în care lucrarea s-a terminat.'
  const x = valOf(v, r.key)
  const old = date ? (x.d[date] ?? 0) : x.ant
  const t = tot(v, r.key) - old + n
  if (r.cant !== null && t > r.cant + EPS) {
    return `${r.full}: cantitatea este ${fmt(r.cant)} ${r.um}. Cu această valoare ar fi ${fmt(t)}.`
  }
  return null
}

function fmt(n: number): string {
  return n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
}

/** Valorile după ce o celulă primește `n` (0 = golește celula). Nu modifică intrarea. */
export function withCell(v: Values, key: string, date: string | null, n: number): Values {
  const out = new Map(v)
  const x = valOf(v, key)
  const d = { ...x.d }
  let ant = x.ant
  if (date) {
    if (n) d[date] = n
    else delete d[date]
  } else ant = n
  out.set(key, { ant, d })
  return out
}

// ── Zile lucrătoare și graficul de execuție ──────────────────────────────

const DAY = 864e5
const isoMs = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export const msIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Lunea de dinainte (sau din) ziua dată: baza numărătorii de zile lucrătoare. */
export function mondayOf(iso: string): number {
  const ms = isoMs(iso)
  const wd = (new Date(ms).getUTCDay() + 6) % 7 // luni = 0
  return ms - wd * DAY
}

/** Calendarul de zile lucrătoare Lu–Vi pornind de la lunea `base`. */
export function workdays(base: number) {
  const toIdx = (s: string) => {
    const D = Math.round((isoMs(s) - base) / DAY)
    const w = Math.floor(D / 7)
    const r = D - w * 7
    return w * 5 + Math.min(r, 5)
  }
  const idxMs = (i: number) => {
    const w = Math.floor(i / 5)
    const r = i - w * 5
    return base + (w * 7 + r) * DAY
  }
  return { toIdx, idxMs }
}

export interface Plan {
  people: number
  days: number
  /** gol = după lucrarea `after`, sau azi */
  start: string
  after: string
}

/**
 * Planul fiecărei lucrări nefinalizate. Ce n-a fost scris de om e implicit:
 * 2 oameni, 1 zi, după lucrarea nefinalizată dinainte (secțiunile într-un șir,
 * căminele în alt șir), iar prima din șir pornește azi.
 */
export function plansOf(v: Values, m: Model, saved: PlanRow[]): Map<string, Plan> {
  const byKey = new Map(saved.map((p) => [p.row_key, p]))
  const out = new Map<string, Plan>()
  const prev: Record<string, string> = { w: '', p: '' }
  for (const r of m.tasks) {
    const s = byKey.get(r.key)
    if (s) {
      out.set(r.key, {
        people: Number(s.people),
        days: Number(s.days),
        start: s.start_date ?? '',
        after: s.after_key ?? '',
      })
    } else if (!isDoneRow(v, r)) {
      out.set(r.key, { people: 2, days: 1, start: '', after: prev[r.kind] })
    } else {
      out.set(r.key, { people: 2, days: 1, start: '', after: '' })
    }
    if (!isDoneRow(v, r)) prev[r.kind] = r.key
  }
  return out
}

export interface Span {
  /** index de zi lucrătoare, început inclusiv */
  s: number
  /** index de zi lucrătoare, sfârșit exclusiv */
  e: number
}

/**
 * Când se face fiecare lucrare. O lucrare nefinalizată pornește la data ei,
 * sau imediat după lucrarea pe care o urmează; dacă aceea e gata, pornește azi.
 * O lucrare gata stă în ziua ultimei ei intrări.
 */
export function schedule(
  v: Values,
  m: Model,
  plans: Map<string, Plan>,
  today: string,
  base: number
): Map<string, Span> {
  const { toIdx } = workdays(base)
  const todayIdx = toIdx(today)
  const memo = new Map<string, Span>()
  const calc = (r: Row, stack: Set<string>): Span => {
    const hit = memo.get(r.key)
    if (hit) return hit
    const pl = plans.get(r.key) ?? { people: 2, days: 1, start: '', after: '' }
    const z = Math.max(0, pl.days || 0)
    let s: number
    const after = pl.after ? m.byKey.get(pl.after) : undefined
    if (isDoneRow(v, r)) {
      const ld = lastDay(v, r.key)
      s = ld ? toIdx(ld) : toIdx(msIso(base))
    } else if (pl.start) {
      s = toIdx(pl.start)
    } else if (after && !stack.has(after.key)) {
      stack.add(r.key)
      const pr = calc(after, stack)
      stack.delete(r.key)
      s = isDoneRow(v, after) ? todayIdx : pr.e
    } else s = todayIdx
    const out = { s, e: s + z }
    memo.set(r.key, out)
    return out
  }
  for (const r of m.tasks) calc(r, new Set())
  return memo
}

/** Ziua de început a unei bucăți din grafic. */
export const startMs = (x: Span, base: number) => workdays(base).idxMs(Math.floor(x.s))
/** Ultima zi lucrată a unei bucăți din grafic (inclusiv). */
export const endMs = (x: Span, base: number) =>
  workdays(base).idxMs(x.e > x.s ? Math.ceil(x.e - EPS) - 1 : Math.floor(x.s))

/** Final estimat = cel mai târziu sfârșit dintre lucrările nefinalizate. */
export function jobEnd(v: Values, m: Model, sch: Map<string, Span>, base: number): string | null {
  let end: number | null = null
  for (const r of m.tasks) {
    if (isDoneRow(v, r)) continue
    const e = endMs(sch.get(r.key)!, base)
    if (end === null || e > end) end = e
  }
  return end === null ? null : msIso(end)
}

/** Drumul critic: de la prima la ultima lucrare rămasă, cu golurile în care nu e nimic planificat. */
export function critical(v: Values, m: Model, sch: Map<string, Span>) {
  const rem = m.tasks
    .filter((r) => !isDoneRow(v, r))
    .map((r) => sch.get(r.key)!)
    .filter((x) => x.e > x.s)
    .sort((a, b) => a.s - b.s)
  if (!rem.length) return null
  let cur = rem[0].e
  const gaps: [number, number][] = []
  for (const r of rem.slice(1)) {
    if (r.s > cur + EPS) gaps.push([cur, r.s])
    cur = Math.max(cur, r.e)
  }
  return { s: rem[0].s, e: cur, gaps, gapDays: gaps.reduce((t, g) => t + (g[1] - g[0]), 0) }
}

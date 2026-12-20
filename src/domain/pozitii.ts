// Trackerul „Poziții din ofertă" (primul: R09-R18 BESS Potlogi): rândurile sunt
// pozițiile ofertei, pe capitole, în UM-ul ofertei (mc, mp, kg). Regulile:
//  1. Pe zi se trece cantitatea executată pe fiecare poziție; fără dată =
//     „Executat anterior". Totalul nu trece de cantitatea poziției.
//  2. Progresul se NUMĂRĂ: % poziție = executat / cantitate; % capitol = media
//     pozițiilor lui; % total = media tuturor pozițiilor. Nu se cântărește în bani.
//  3. Beneficiar și subcontractor măsoară executatul la zi (aceeași cantitate),
//     fiecare cu prețul lui. Restul e în domain/situatii.
//  4. Cantitatea unei poziții se schimbă în grilă; nu coboară sub ce s-a
//     executat sau măsurat.
import { tot, valOf, type Cell, type Values } from './trackerV2'
import { masCum, r2, r3, type Adit, type Measurement, type Payment, type SitModel } from './situatii'

export interface PLinie {
  id: string
  fel: string
  /** „Beton C30/37 XC2" */
  scurt: string
  um: string
  cant: number
  /** prețul beneficiarului, lei / UM */
  pu: number
  /** prețul subcontractorului, lei / UM */
  puSub: number
  /** denumirea din ofertă, pentru situații */
  den: string
  /** poziție numărată pe bucăți (Priză Vidraru): cantitatea din ofertă pe o
   *  bucată, în `umOf`. Atunci `um` = 'buc', iar `pu`/`puSub` sunt pe `umOf`,
   *  ca în ofertă; situațiile arată cantitățile în `umOf`. */
  pe?: number
  umOf?: string
}

/** Un dreptunghi pe hartă. */
export interface PForma {
  nume?: string
  x: number
  y: number
  w: number
  h: number
}

/** O parte a lucrării care se apasă pe hartă. */
export interface PZona {
  id: string
  nume: string
  /** numele scurt de pe hartă */
  scurt?: string
  /** grupul (vana) de care ține bucata */
  grup?: string
  /** pozițiile din tracker ale zonei */
  lucrari: string[]
  /** bucată: fazele se bifează pe hartă, pe bucată, și adaugă 1 în tracker */
  buc?: boolean
  x?: number
  y?: number
  w?: number
  h?: number
  forme?: PForma[]
  /** forme subțiri, desenate plin (țevi) */
  teava?: boolean
  /** liniuțe numărate, una pe bucată (barbacane) */
  linii?: [number, number, number, number][]
  /** eticheta și punctele de stare, când zona nu are dreptunghi propriu */
  et?: { x: number; y: number; a?: 'start' | 'middle' | 'end' }
  pt?: { x: number; y: number }
  lead?: [number, number, number, number]
  hit?: PForma[]
  /** poziția a cărei cantitate apare lângă nume */
  principal?: string
}

export interface PHarta {
  w: number
  h: number
  /** forme gri, doar pentru orientare */
  repere?: (PForma & { nume: string; contur?: boolean; ex?: number; ey?: number })[]
  /** contur punctat în jurul bucăților de la aceeași vană */
  grupuri?: (PForma & { nume: string })[]
  /** fundal: c = podea, zid, fir, bloc, perete, gol */
  fundal?: { c: string; d?: string; x?: number; y?: number; w?: number; h?: number }[]
  zone: PZona[]
}

export interface PCapitol {
  id: string
  nr: number
  nume: string
  /** planșele („R09–R14") */
  plan: string
  linii: PLinie[]
}

export interface PConfig {
  proiect: string
  job: string
  client: string
  sub: string
  contractSub: string
  start: string
  oferte: { fisier: string; ce: string; tip?: string; titlu?: string }[]
  semnaturi: { sub: string; socend: string[]; adc: string }
  /** coloanele din „Progres pe capitole": [fel, nume] */
  feluri: [string, string][]
  capitole: PCapitol[]
  situatii?: boolean
  harta?: PHarta
}

export interface PModel {
  cfg: PConfig
  v: Values
  mas: Measurement[]
  plati: Payment[]
  adit: Adit[]
}

export const lKey = (id: string) => `l|${id}`

export const linii = (cfg: PConfig) => cfg.capitole.flatMap((c) => c.linii)
export const linie = (cfg: PConfig, id: string) => linii(cfg).find((l) => l.id === id)!
export const capTitlu = (c: PCapitol) => `Cap. ${c.nr} · ${c.nume}${c.plan ? ` (${c.plan})` : ''}`

/** Executat pe o poziție (sau o lucrare adițională), până la o dată inclusiv. */
export function doneKey(v: Values, key: string, asOf?: string): number {
  if (!asOf) return r3(tot(v, key))
  const x = valOf(v, key)
  let n = x.ant
  for (const d in x.d) if (d <= asOf) n += x.d[d]
  return r3(n)
}
export const done = (m: PModel, id: string, asOf?: string) => doneKey(m.v, lKey(id), asOf)

// ── progresul, prin numărare ─────────────────────────────────────────────

const media = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
export const progLin = (m: PModel, id: string) => {
  const l = linie(m.cfg, id)
  return l.cant ? Math.min(1, done(m, id) / l.cant) : 0
}
export const progCap = (m: PModel, c: PCapitol) => media(c.linii.map((l) => progLin(m, l.id)))
export const progres = (m: PModel) => media(linii(m.cfg).map((l) => progLin(m, l.id)))
export const terminate = (m: PModel) => linii(m.cfg).filter((l) => progLin(m, l.id) >= 1).length
export const antCap = (m: PModel, c: PCapitol) => c.linii.reduce((a, l) => a + valOf(m.v, lKey(l.id)).ant, 0)

// ── situațiile ───────────────────────────────────────────────────────────

export function sitOf(m: PModel): SitModel {
  const cfg = m.cfg
  return {
    head: { proiect: cfg.proiect, job: cfg.job, client: cfg.client, sub: cfg.sub, start: cfg.start, semnaturi: cfg.semnaturi },
    colLabel: 'Poziție',
    lines: cfg.capitole.flatMap((c) =>
      c.linii.map((l) => {
        const pe = l.pe ?? 1
        return {
          id: l.id,
          short: l.scurt,
          sub: `Cap. ${c.nr}`,
          cap: { nr: String(c.nr), nume: c.nume },
          nume: l.den,
          den: `${l.den} (${c.nume})`,
          um: l.umOf ?? l.um,
          cant: l.pe ? r2(l.cant * pe) : l.cant,
          pret: { client: l.pu, sub: l.puSub },
          ctr: cfg.contractSub || undefined,
        }
      })
    ),
    earned: (_side, id, asOf) => {
      const pe = linie(cfg, id).pe
      return pe ? r2(done(m, id, asOf) * pe) : done(m, id, asOf)
    },
    adit: m.adit,
    aditExec: (id, asOf) => doneKey(m.v, `x|${id}`, asOf),
    mas: m.mas,
    plati: m.plati,
    rq: r3,
    step: 0.01,
    nimicClient: 'Nimic nou de măsurat.',
  }
}

// ── verificări la scriere ────────────────────────────────────────────────

/** Cantitatea unei poziții nu coboară sub ce s-a executat sau măsurat. */
export function minCant(m: PModel, id: string): number {
  const s = sitOf(m)
  const pe = linie(m.cfg, id).pe ?? 1
  return Math.max(done(m, id), r3(masCum(s, 'client', id) / pe), r3(masCum(s, 'sub', id) / pe))
}
export function checkQty(m: PModel, id: string, n: number): string | null {
  if (!(n > 0) || !Number.isFinite(n)) return 'Cantitatea trebuie să fie un număr mai mare decât zero.'
  const min = minCant(m, id)
  if (n < min) return `Cantitatea nu poate fi sub ${min.toLocaleString('ro-RO')}: atât s-a executat sau s-a măsurat deja.`
  return null
}

const fmt = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 3 })

/** O celulă din grilă. `old` = valoarea de acum a celulei. */
export function checkCell(m: PModel, key: string, n: number, old: number): string | null {
  if (!(n >= 0) || !Number.isFinite(n)) return 'Scrie un număr, de exemplu 2,5.'
  const total = r3(doneKey(m.v, key) - old + n)
  const [k, id] = key.split('|')
  if (k === 'x') {
    const x = m.adit.find((a) => a.id === id)
    return x && total > x.cant ? `Lucrarea are doar ${fmt(x.cant)} ${x.um} în comandă.` : null
  }
  const l = linie(m.cfg, id)
  if (total > l.cant) return `${l.scurt}: cantitatea este ${fmt(l.cant)} ${l.um}. Cu această valoare ar fi ${fmt(total)}.`
  return null
}

export function rowDone(m: PModel, key: string): boolean {
  const [, id] = key.split('|')
  return doneKey(m.v, key) >= linie(m.cfg, id).cant
}

// ── harta ────────────────────────────────────────────────────────────────

export type HStare = 'gata' | 'lucru' | 'nou'

/** Bifa unei faze pe o bucată: celula `h|zonă|poziție` (1 = gata). */
export const hKey = (zona: string, id: string) => `h|${zona}|${id}`
export const isHKey = (key: string) => key.startsWith('h|')

/** Progresul unei lucrări pe zonă, 0..1. */
export const hProg = (m: PModel, z: PZona, id: string) =>
  z.buc ? (tot(m.v, hKey(z.id, id)) > 0 ? 1 : 0) : progLin(m, id)

export function hStare(m: PModel, z: PZona): HStare {
  const p = z.lucrari.map((id) => hProg(m, z, id))
  return p.length && p.every((x) => x >= 1) ? 'gata' : p.some((x) => x > 0) ? 'lucru' : 'nou'
}

/** Pentru zonele cu liniuțe: câte bucăți sunt gata și câte sunt începute. */
export function hBucati(m: PModel, z: PZona): { gata: number; incepute: number } {
  const n = z.linii?.length ?? 0
  const p = z.lucrari.map((id) => hProg(m, z, id))
  if (!n || !p.length) return { gata: 0, incepute: 0 }
  return { gata: Math.floor(n * Math.min(...p) + 1e-9), incepute: Math.ceil(n * Math.max(...p) - 1e-9) }
}

/**
 * Bifezi sau scoți bifa unei faze de pe o bucată. Întoarce celulele de scris:
 * bifa (`h|…`) și poziția din tracker, care crește cu 1 azi (dacă nu e plină)
 * sau scade cu 1: din ziua de azi, altfel din ultima zi cu cantitate, la urmă
 * din „Executat anterior".
 */
export function hToggle(m: PModel, cells: Cell[], z: PZona, id: string, today: string): Cell[] {
  const hk = hKey(z.id, id)
  const lk = lKey(id)
  const on = tot(m.v, hk) > 0
  const out: Cell[] = [{ row_key: hk, work_date: null, qty: on ? 0 : 1 }]
  const mine = cells.filter((c) => c.row_key === lk && c.qty > 0)
  if (!on) {
    if (done(m, id) < linie(m.cfg, id).cant) {
      const c = mine.find((x) => x.work_date === today)
      out.push({ row_key: lk, work_date: today, qty: r3((c?.qty ?? 0) + 1) })
    }
  } else {
    const rank = (c: Cell) => (c.work_date === today ? '9999' : (c.work_date ?? ''))
    const c = [...mine].sort((a, b) => (rank(a) < rank(b) ? 1 : -1))[0]
    if (c) out.push({ row_key: lk, work_date: c.work_date, qty: Math.max(0, r3(c.qty - 1)) })
  }
  return out
}

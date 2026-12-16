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
import { tot, valOf, type Values } from './trackerV2'
import { masCum, r3, type Adit, type Measurement, type Payment, type SitModel } from './situatii'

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
  oferte: { fisier: string; ce: string }[]
  semnaturi: { sub: string; socend: string[]; adc: string }
  /** coloanele din „Progres pe capitole": [fel, nume] */
  feluri: [string, string][]
  capitole: PCapitol[]
  situatii?: boolean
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
      c.linii.map((l) => ({
        id: l.id,
        short: l.scurt,
        sub: `Cap. ${c.nr}`,
        den: `${l.den} (${c.nume})`,
        um: l.um,
        cant: l.cant,
        pret: { client: l.pu, sub: l.puSub },
        ctr: cfg.contractSub || undefined,
      }))
    ),
    earned: (_side, id, asOf) => done(m, id, asOf),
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
  return Math.max(done(m, id), masCum(s, 'client', id), masCum(s, 'sub', id))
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

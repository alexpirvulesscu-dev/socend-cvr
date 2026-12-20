// Situațiile de lucrări și de plată, comune pentru orice tracker cu bani
// (Fundații pe bucată, Poziții din ofertă). Fiecare tracker își descrie
// rândurile (`SitLine`) și spune cât e „de măsurat" pe fiecare; de aici în jos
// totul se calculează la fel:
//  · Propunerea = executat la zi - măsurat anterior. La beneficiar nu se
//    schimbă de mână, la subcontractor da (o linie cu minus = regularizare).
//  · Lucrările adiționale merg doar către beneficiar.
//  · Rest de plată = măsurat cumulat - plăți - rețineri.
import type { Adit, Measurement, Payment, Side } from './fundatii'

export type { Adit, Measurement, Payment, Side }

export const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100
export const r3 = (x: number) => Math.round((x + Number.EPSILON) * 1000) / 1000

/** Capitolul din tracker al unei linii („I. Rosturi de lucru"). */
export interface SitCap {
  nr: string
  nume: string
}

export interface SitLine {
  id: string
  /** capitolul din tracker; trackerele fără capitole (fundații pe bucată) nu au */
  cap?: SitCap
  /** denumirea din ofertă, fără capitol (documentul o pune sub rândul capitolului) */
  nume?: string
  /** eticheta scurtă din tabel („F1", „Cofraje") */
  short: string
  /** a doua parte a etichetei, ascunsă pe telefon („Descărcătoare 110 kV") */
  sub?: string
  /** denumirea din documentul printat */
  den: string
  um: string
  cant: number
  pret: Record<Side, number>
  /** numărul contractului subcontractorului de care ține linia */
  ctr?: string
  /** linia e doar în situația acestei părți (galerie: beneficiarul și subcontractorul au liste diferite) */
  doar?: Side
  /** linia nu are lucrare în tracker: fără „executat la zi" și fără propunere */
  liber?: boolean
}

export interface SitHead {
  proiect: string
  job: string
  client: string
  sub: string
  start: string
  semnaturi: { sub: string; socend: string[]; adc: string }
}

export interface SitModel {
  head: SitHead
  /** „Tip fundație", „Poziție" */
  colLabel: string
  lines: SitLine[]
  /** cât e de măsurat pe o linie, până la o dată (inclusiv) */
  earned: (side: Side, id: string, asOf?: string) => number
  adit: Adit[]
  aditExec: (id: string, asOf?: string) => number
  mas: Measurement[]
  plati: Payment[]
  /** rotunjirea cantităților (bucăți: 2 zecimale, mc/kg: 3) */
  rq: (x: number) => number
  /** pasul căsuței de cantitate la subcontractor */
  step: number
  /** mesajul când propunerea la beneficiar e goală */
  nimicClient: string
  /** și la beneficiar cantitățile se scriu de mână (galerie: linii fără lucrare în tracker) */
  manualClient?: boolean
}

const lineOf = (s: SitModel, id: string) => s.lines.find((l) => l.id === id)!

/** Rândurile, grupate pe capitole, în ordinea din tracker. Fără capitole = un singur grup. */
export function peCapitole<T extends { cap?: SitCap }>(rows: T[]): { cap?: SitCap; rows: T[] }[] {
  const out: { cap?: SitCap; rows: T[] }[] = []
  const idx = new Map<string, number>()
  for (const r of rows) {
    const k = r.cap?.nr ?? ''
    if (!idx.has(k)) {
      idx.set(k, out.length)
      out.push({ cap: r.cap, rows: [] })
    }
    out[idx.get(k)!].rows.push(r)
  }
  return out
}
export const titluCap = (c: SitCap) => `${c.nr}. ${c.nume}`

/** Liniile din situația unei părți. */
export const linesOf = (s: SitModel, side: Side) => s.lines.filter((l) => !l.doar || l.doar === side)

export const masOf = (s: SitModel, side: Side) =>
  s.mas.filter((x) => x.party === side).sort((a, b) => a.nr - b.nr)
export const masCum = (s: SitModel, side: Side, id: string) =>
  s.rq(masOf(s, side).reduce((a, x) => a + (x.lines[id] ?? 0), 0))
export const masAditCum = (s: SitModel, id: string) =>
  s.rq(masOf(s, 'client').reduce((a, x) => a + (x.adit[id] ?? 0), 0))

export function contract(s: SitModel, side: Side): number {
  let v = linesOf(s, side).reduce((a, l) => a + r2(l.cant * l.pret[side]), 0)
  if (side === 'client') v += s.adit.reduce((a, x) => a + r2(x.cant * x.pu), 0)
  return r2(v)
}

export function valEarned(s: SitModel, side: Side, asOf?: string): number {
  let v = linesOf(s, side).reduce((a, l) => a + r2(s.earned(side, l.id, asOf) * l.pret[side]), 0)
  if (side === 'client') v += s.adit.reduce((a, x) => a + r2(s.aditExec(x.id, asOf) * x.pu), 0)
  return r2(v)
}

export function valMas(s: SitModel, side: Side, x: Pick<Measurement, 'lines' | 'adit'>): number {
  let v = linesOf(s, side).reduce((a, l) => a + r2((x.lines[l.id] ?? 0) * l.pret[side]), 0)
  if (side === 'client') v += s.adit.reduce((a, d) => a + r2((x.adit[d.id] ?? 0) * d.pu), 0)
  return r2(v)
}

export const valMasCum = (s: SitModel, side: Side) => r2(masOf(s, side).reduce((a, x) => a + valMas(s, side, x), 0))
export const totalPlati = (s: SitModel) => r2(s.plati.reduce((a, p) => a + (p.kind === 'plata' ? p.amount : 0), 0))
export const totalRetineri = (s: SitModel) => r2(s.plati.reduce((a, p) => a + (p.kind === 'retinere' ? p.amount : 0), 0))
export const restPlata = (s: SitModel) => r2(valMasCum(s, 'sub') - totalPlati(s) - totalRetineri(s))

/** Propunerea pentru o măsurătoare nouă: executat la data „până la" minus ce s-a măsurat deja. */
export function propunere(s: SitModel, side: Side, asOf: string) {
  const lines: Record<string, number> = {}
  const adit: Record<string, number> = {}
  for (const l of linesOf(s, side)) {
    if (l.liber) continue
    const v = s.rq(s.earned(side, l.id, asOf) - masCum(s, side, l.id))
    if (v !== 0) lines[l.id] = v
  }
  if (side === 'client')
    for (const x of s.adit) {
      const v = s.rq(s.aditExec(x.id, asOf) - masAditCum(s, x.id))
      if (v !== 0) adit[x.id] = v
    }
  return { lines, adit }
}

/** Banii, la fel pentru orice tracker. */
export function bani(s: SitModel) {
  const cC = contract(s, 'client')
  const cS = contract(s, 'sub')
  const mC = valMasCum(s, 'client')
  return {
    client: { contract: cC, executat: valEarned(s, 'client'), masurat: mC, ramasDeMasurat: r2(cC - mC) },
    sub: {
      contract: cS,
      executat: valEarned(s, 'sub'),
      masurat: valMasCum(s, 'sub'),
      platit: totalPlati(s),
      retineri: totalRetineri(s),
      restDePlata: restPlata(s),
    },
    marja: r2(cC - cS),
  }
}

/** Contractele subcontractorului pe care le atinge o măsurătoare. */
export function contracteIn(s: SitModel, x: Pick<Measurement, 'lines'>): string[] {
  return [...new Set(s.lines.filter((l) => x.lines[l.id] && l.ctr).map((l) => l.ctr!))]
}

export { lineOf }

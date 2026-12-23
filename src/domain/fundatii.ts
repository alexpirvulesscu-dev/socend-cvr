// Trackerul „Fundații" (Tracker Tip 3): fundații pe bucată, pe tipuri și faze.
// Doar calcule, fără React și fără Supabase. Regulile (0044, predarea lui Alex):
//  1. Pe zi se trece câte fundații au terminat o fază; fără dată = „Executat anterior".
//  2. Cuzineții nu pot fi mai mulți decât tălpile, la același tip.
//  3. Beneficiarul se măsoară doar pe fundații complete (cuzineți turnați), bucăți întregi.
//  4. Subcontractorul: talpa = 1/2 fundație, cuzineții = 1/2; turnare unică = 1.
//     Propunerea = executat la zi - măsurat anterior, se poate schimba de mână.
//  5. Progresul se numără: faze terminate / (fundații x faze). Nu se cântărește în bani.
//  6. Rest de plată = măsurat - plăți - rețineri.
import { tot, valOf, type Cell, type Values } from './trackerV2'
import type { SitModel } from './situatii'

export type Faza = 'armare' | 'cofrare' | 'piese' | 'talpa' | 'cuzinet'
export type Side = 'client' | 'sub'

export interface FTip {
  id: string
  cap?: string
  /** numele scurt, la tipurile fără cod F (Paratrăsnet, CCTV) */
  eticheta?: string
  nume: string
  buc: number
  dims: string
  /** contractul subcontractorului de care ține tipul */
  ctr: string
  pretADC: number
  pretSub: number
  piese: string
  /** mc pe fundație: [talpă, cuzineți] */
  mc: [number, number]
  /** numele turnărilor: [talpă, cuzineți] */
  turn: [string, string]
  faze?: Faza[]
  /** [fază ofertă, UM, cantitate / fundație, PU inițial, PU negociat] (Potlogi) */
  linii?: [string, string, number, number, number][]
  /** kg armătură și mp cofraj pe fundație, la trackerele fără linii de ofertă (Răcari); gol = necunoscut */
  kg?: number | null
  mp?: number | null
}

export interface HartaFund {
  id: string
  tip: string
  x: number
  y: number
  forma?: 'lung'
}

export interface FConfig {
  proiect: string
  job: string
  client: string
  sub: string
  contracteSub: Record<string, string>
  start: string
  regulaSub: { talpa: number; cuzinet: number }
  oferte: { fisier: string; ce: string }[]
  semnaturi: { sub: string; socend: string[]; adc: string }
  faze: Faza[]
  tipuri: FTip[]
  situatii?: boolean
  harta: {
    w: number
    h: number
    grupuri: [number, number, number, number][]
    etichete: [number, number, string][]
    fundatii: HartaFund[]
  }
}

export interface Measurement {
  id: string
  party: Side
  nr: number
  date_from: string
  date_to: string
  /** bucăți pe tip */
  lines: Record<string, number>
  /** cantități pe lucrări adiționale (doar beneficiar) */
  adit: Record<string, number>
  manual: boolean
  /** ciornă până e semnată în „Situații de lucrări" */
  stare?: 'ciorna' | 'semnata'
}

export interface Payment {
  id: string
  kind: 'plata' | 'retinere'
  reason: string | null
  pay_date: string
  amount: number
  note: string | null
}

/** Lucrare adițională către beneficiar (cvr_tracker_rows, grp 'adi'). */
export interface Adit {
  id: string
  label: string
  um: string
  cant: number
  pu: number
  /** grupul din grilă în care stă (zonă, capitol, tip); gol = „Lucrări adiționale" (0049) */
  section?: string | null
  /** rând simplu, fără preț, adăugat cu „+"; nu intră în bani (0049) */
  plain?: boolean
}

export interface FModel {
  cfg: FConfig
  v: Values
  mas: Measurement[]
  plati: Payment[]
  adit: Adit[]
}

export const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100

export const fKey = (t: string, f: Faza) => `f|${t}|${f}`
export const aKey = (id: string) => `x|${id}`

export const tipOf = (cfg: FConfig, t: string) => cfg.tipuri.find((x) => x.id === t)!
export const fazeT = (cfg: FConfig, t: string): Faza[] => tipOf(cfg, t).faze ?? cfg.faze
export const areTalpa = (cfg: FConfig, t: string) => fazeT(cfg, t).includes('talpa')
export const lbl = (t: FTip) => t.eticheta ?? `${t.id} · ${t.nume}`

export function fazaNume(t: FTip, f: Faza): string {
  if (f === 'armare') return 'Armare'
  if (f === 'cofrare') return 'Cofrare'
  if (f === 'piese') return 'Piese metalice înglobate'
  return f === 'talpa' ? t.turn[0] : t.turn[1]
}
export const fazaScurt = (t: FTip, f: Faza) => (f === 'piese' ? 'Piese metalice' : fazaNume(t, f))

/** Cantitatea fazei pe o fundație, scurt: „110,13 kg", „1 set", „1,69 mc". */
export function fazaDet(t: FTip, f: Faza): string {
  const q = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
  if (f === 'armare') {
    const kg = t.linii?.[0]?.[2] ?? t.kg
    return kg ? `${q(kg)} kg` : ''
  }
  if (f === 'cofrare') {
    const mp = t.linii?.[1]?.[2] ?? t.mp
    return mp ? `${q(mp)} mp` : ''
  }
  if (f === 'piese') return '1 set'
  return `${q(t.mc[f === 'talpa' ? 0 : 1])} mc`
}

/** Denumirea lungă din situații: „Execuție fundații F1 - descărcătoare 110 kV (...)". */
export function denLunga(t: FTip): string {
  const n = t.nume.charAt(0).toLowerCase() + t.nume.slice(1)
  return t.eticheta ? `Execuție ${n} (${t.dims})` : `Execuție fundații ${t.id} - ${n} (${t.dims})`
}

/** Executat pe un rând, până la o dată (inclusiv); fără dată = tot. */
export function doneKey(v: Values, key: string, asOf?: string): number {
  if (!asOf) return tot(v, key)
  const x = valOf(v, key)
  let n = x.ant
  for (const d in x.d) if (d <= asOf) n += x.d[d]
  return n
}
export const done = (m: FModel, t: string, f: Faza, asOf?: string) => doneKey(m.v, fKey(t, f), asOf)

export const totalBuc = (cfg: FConfig) => cfg.tipuri.reduce((a, t) => a + t.buc, 0)
export const pret = (cfg: FConfig, side: Side, t: string) =>
  side === 'client' ? tipOf(cfg, t).pretADC : tipOf(cfg, t).pretSub

/** Executat „de măsurat", în bucăți: beneficiar = complete; subcontractor = 1/2 talpă + 1/2 cuzineți. */
export function earned(m: FModel, side: Side, t: string, asOf?: string): number {
  const cuz = done(m, t, 'cuzinet', asOf)
  if (side === 'client' || !areTalpa(m.cfg, t)) return cuz
  return r2(m.cfg.regulaSub.talpa * done(m, t, 'talpa', asOf) + m.cfg.regulaSub.cuzinet * cuz)
}

// ── progresul, prin numărare ─────────────────────────────────────────────

export const pasiTip = (m: FModel, t: string) =>
  fazeT(m.cfg, t).reduce((a, f) => a + Math.min(done(m, t, f), tipOf(m.cfg, t).buc), 0)
export const pasiTotalTip = (m: FModel, t: string) => tipOf(m.cfg, t).buc * fazeT(m.cfg, t).length
export const progresTip = (m: FModel, t: string) => {
  const n = pasiTotalTip(m, t)
  return n ? pasiTip(m, t) / n : 0
}
export const pasi = (m: FModel) => m.cfg.tipuri.reduce((a, t) => a + pasiTip(m, t.id), 0)
export const pasiTotal = (m: FModel) => m.cfg.tipuri.reduce((a, t) => a + pasiTotalTip(m, t.id), 0)

/** % realizat pe un rând de fază (ca în Excel). */
export function progRow(m: FModel, t: string, f: Faza): number {
  const b = tipOf(m.cfg, t).buc
  return b ? Math.min(1, done(m, t, f) / b) : 0
}
/** % pe tip, în grilă: media fazelor (ca în Excel). */
export const progTipAvg = (m: FModel, t: string) => {
  const fz = fazeT(m.cfg, t)
  return fz.reduce((a, f) => a + progRow(m, t, f), 0) / fz.length
}
export const antTip = (m: FModel, t: string) => r2(fazeT(m.cfg, t).reduce((a, f) => a + valOf(m.v, fKey(t, f)).ant, 0))

// ── bani ─────────────────────────────────────────────────────────────────

export const aditExec = (m: FModel, id: string, asOf?: string) => r2(doneKey(m.v, aKey(id), asOf))
const valAditExec = (m: FModel, asOf?: string) => r2(m.adit.reduce((a, x) => a + r2(aditExec(m, x.id, asOf) * x.pu), 0))
const valAditContract = (m: FModel) => r2(m.adit.reduce((a, x) => a + r2(x.cant * x.pu), 0))

export const contract = (m: FModel, side: Side) =>
  r2(m.cfg.tipuri.reduce((a, t) => a + t.buc * pret(m.cfg, side, t.id), 0) + (side === 'client' ? valAditContract(m) : 0))

export const valEarned = (m: FModel, side: Side, asOf?: string) =>
  r2(
    m.cfg.tipuri.reduce((a, t) => a + earned(m, side, t.id, asOf) * pret(m.cfg, side, t.id), 0) +
      (side === 'client' ? valAditExec(m, asOf) : 0)
  )

export const masOf = (m: FModel, side: Side) => m.mas.filter((x) => x.party === side).sort((a, b) => a.nr - b.nr)
export const masCum = (m: FModel, side: Side, t: string) => r2(masOf(m, side).reduce((a, x) => a + (x.lines[t] ?? 0), 0))
export const masAditCum = (m: FModel, id: string) => r2(masOf(m, 'client').reduce((a, x) => a + (x.adit[id] ?? 0), 0))

export function valMas(m: FModel, side: Side, x: Pick<Measurement, 'lines' | 'adit'>): number {
  let v = m.cfg.tipuri.reduce((a, t) => a + r2((x.lines[t.id] ?? 0) * pret(m.cfg, side, t.id)), 0)
  if (side === 'client') v += m.adit.reduce((a, d) => a + r2((x.adit[d.id] ?? 0) * d.pu), 0)
  return r2(v)
}
export const valMasCum = (m: FModel, side: Side) => r2(masOf(m, side).reduce((a, x) => a + valMas(m, side, x), 0))
export const totalPlati = (m: FModel) => r2(m.plati.reduce((a, p) => a + (p.kind === 'plata' ? p.amount : 0), 0))
export const totalRetineri = (m: FModel) => r2(m.plati.reduce((a, p) => a + (p.kind === 'retinere' ? p.amount : 0), 0))
export const restPlata = (m: FModel) => r2(valMasCum(m, 'sub') - totalPlati(m) - totalRetineri(m))

/** Propunerea pentru o măsurătoare nouă: executat la data „până la" minus ce s-a măsurat deja. */
export function propunere(m: FModel, side: Side, asOf: string) {
  const lines: Record<string, number> = {}
  const adit: Record<string, number> = {}
  for (const t of m.cfg.tipuri) {
    const v = r2(earned(m, side, t.id, asOf) - masCum(m, side, t.id))
    if (v !== 0) lines[t.id] = v
  }
  if (side === 'client')
    for (const x of m.adit) {
      const v = r2(aditExec(m, x.id, asOf) - masAditCum(m, x.id))
      if (v !== 0) adit[x.id] = v
    }
  return { lines, adit }
}

// ── verificări la scriere ────────────────────────────────────────────────

/** Cantitatea unui tip nu coboară sub ce s-a executat sau măsurat. */
export function minBuc(m: FModel, t: string): number {
  return Math.max(
    1,
    ...fazeT(m.cfg, t).map((f) => done(m, t, f)),
    Math.ceil(masCum(m, 'client', t)),
    Math.ceil(masCum(m, 'sub', t))
  )
}
export function checkQty(m: FModel, t: string, n: number): string | null {
  if (!Number.isInteger(n) || n < 1) return 'Cantitatea trebuie să fie un număr întreg.'
  const min = minBuc(m, t)
  if (n < min) return `Cantitatea nu poate fi sub ${min}: atât s-a executat sau s-a măsurat deja.`
  return null
}

/** O celulă din grilă. `old` = valoarea de acum a celulei. */
export function checkCell(m: FModel, key: string, n: number, old: number): string | null {
  if (!(n >= 0) || !Number.isFinite(n)) return 'Scrie un număr, de exemplu 2.'
  const [k, t, f] = key.split('|') as ['f' | 'x', string, Faza]
  const total = r2(doneKey(m.v, key) - old + n)
  if (k === 'x') {
    const x = m.adit.find((a) => a.id === t)
    return x && total > x.cant ? `Lucrarea are doar ${x.cant.toLocaleString('ro-RO')} ${x.um} în comandă.` : null
  }
  const nume = lbl(tipOf(m.cfg, t))
  if (!Number.isInteger(n)) return 'Se trec fundații întregi.'
  const max = tipOf(m.cfg, t).buc
  if (total > max) return `${nume} are doar ${max} fundații. Cu această valoare ar fi ${total}.`
  if (f === 'cuzinet' && areTalpa(m.cfg, t) && total > done(m, t, 'talpa'))
    return `La ${nume} sunt turnate doar ${done(m, t, 'talpa')} tălpi. Cuzineții nu pot fi mai mulți.`
  if (f === 'talpa' && total < done(m, t, 'cuzinet'))
    return `La ${nume} sunt deja ${done(m, t, 'cuzinet')} cuzineți turnați. Tălpile nu pot fi mai puține.`
  return null
}

/** Rândul e terminat (pentru „Ascunde lucrările terminate"). */
export function rowDone(m: FModel, key: string): boolean {
  const [k, t] = key.split('|')
  if (k === 'x') {
    const x = m.adit.find((a) => a.id === t)
    return !!x && doneKey(m.v, key) >= x.cant
  }
  return doneKey(m.v, key) >= tipOf(m.cfg, t).buc
}

/** Cifrele comune, aceleași pentru orice tracker din CVR. */
export function cifreComune(m: FModel) {
  const cC = contract(m, 'client')
  const cS = contract(m, 'sub')
  const mC = valMasCum(m, 'client')
  return {
    progres: pasiTotal(m) ? pasi(m) / pasiTotal(m) : 0,
    pasi: pasi(m),
    pasiTotal: pasiTotal(m),
    fundatiiComplete: m.cfg.tipuri.reduce((a, t) => a + done(m, t.id, 'cuzinet'), 0),
    fundatiiTotal: totalBuc(m.cfg),
    client: { contract: cC, executat: valEarned(m, 'client'), masurat: mC, ramasDeMasurat: r2(cC - mC) },
    sub: {
      contract: cS,
      executat: valEarned(m, 'sub'),
      masurat: valMasCum(m, 'sub'),
      platit: totalPlati(m),
      retineri: totalRetineri(m),
      restDePlata: restPlata(m),
    },
    marja: r2(cC - cS),
  }
}

export type { Cell }

/** Trackerul de fundații văzut de situațiile de lucrări (rânduri = tipuri, în bucăți). */
export function sitOf(m: FModel): SitModel {
  const cfg = m.cfg
  return {
    head: { proiect: cfg.proiect, job: cfg.job, client: cfg.client, sub: cfg.sub, start: cfg.start, semnaturi: cfg.semnaturi },
    colLabel: 'Tip fundație',
    lines: cfg.tipuri.map((t) => ({
      id: t.id,
      short: t.eticheta ?? t.id,
      sub: t.eticheta ? undefined : t.nume,
      den: denLunga(t),
      um: 'buc',
      cant: t.buc,
      pret: { client: t.pretADC, sub: t.pretSub },
      ctr: cfg.contracteSub[t.ctr],
    })),
    earned: (side, id, asOf) => earned(m, side, id, asOf),
    adit: m.adit,
    aditExec: (id, asOf) => aditExec(m, id, asOf),
    mas: m.mas,
    plati: m.plati,
    rq: r2,
    step: 0.5,
    nimicClient: 'Nicio fundație completă de măsurat.',
  }
}

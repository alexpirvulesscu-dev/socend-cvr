// Banii situațiilor de lucrări, la fel pentru orice job și orice partener.
// Regulile, pe scurt (planul lui Alex, 19.12.2026):
//  · o situație intră la bani abia după ce e SEMNATĂ; ciorna nu datorează nimic;
//  · de plată = valoare − garanție (procent pe job și parte);
//  · o plată sau o deducere poate fi așezată pe o situație anume (alocare);
//    ce rămâne dintr-o PLATĂ acoperă singur situațiile cele mai vechi, iar ce
//    rămâne peste toate e avans;
//  · o DEDUCERE nealocată nu se scade singură: stă „de dedus" până o aplică omul;
//  · o situație semnată fără factură e „de facturat" (la subcontractor: „nefacturat");
//  · ce e deja măsurat se consideră produs, chiar dacă trackerul nu e la zi,
//    deci „În lucru" = Produs − Măsurat nu e niciodată negativ.
import type { Measurement, Side } from './fundatii'
import { linesOf, masAditCum, masCum, r2, type SitModel } from './situatii'

export type { Side }
export type Stare = 'ciorna' | 'semnata'

export interface Lucrare {
  den: string
  um: string
  cant: number
  pret: number
  val: number
}

/** O situație de lucrări, de oriunde ar veni (măsurătoare pe tracker sau cifre scrise). */
export interface Sit {
  id: string
  /** 'mas' = cvr_measurements, 'man' = cvr_sit_manual */
  src: 'mas' | 'man'
  jobId: string
  party: Side
  partener: string
  nr: number
  /** lucrări executate până la această dată */
  date: string
  val: number
  stare: Stare
  lucrari: Lucrare[]
  text: string | null
  /** factura situației; fără număr = încă nefacturată */
  facturaNr?: string | null
  facturaData?: string | null
  /** contractele subcontractorului pe care le atinge */
  contracte?: string[]
}

export interface Miscare {
  id: string
  party: Side
  partener: string
  kind: 'plata' | 'deducere'
  data: string
  document: string | null
  suma: number
}

export interface Alocare {
  id: string
  miscare_id: string
  sit_id: string
  suma: number
}

/** Același partener, oricum ar fi scris („ROFCONS S.R.L." = „Rofcons s.r.l."). */
export const cheie = (s: string) => s.trim().toLowerCase()
export const cheiePartener = (party: Side, partener: string) => `${party}|${cheie(partener)}`

export interface FinRow extends Sit {
  pct: number
  gar: number
  dePlata: number
  platit: number
  dedus: number
  rest: number
  /** din ce s-a acoperit, în ordine */
  din: { text: string; v: number; camp: 'platit' | 'dedus'; aloc?: string }[]
}

export interface Fin {
  rows: FinRow[]
  plati: Miscare[]
  ded: (Miscare & { ramas: number })[]
  /** plăți care depășesc toate situațiile semnate */
  avans: number
  tot: { val: number; gar: number; platit: number; dedus: number; rest: number; dedRamas: number; n: number }
}

const ziLuna = (iso: string) => `${iso.slice(8)}.${iso.slice(5, 7)}`
const eticheta = (m: Miscare) =>
  `${ziLuna(m.data)} · ${m.document?.trim() || (m.kind === 'deducere' ? 'Deducere' : 'Plată')}`

/**
 * Contul unui partener: plățile și deducerile lui așezate pe situațiile semnate.
 * `sits`, `miscari` și `alocari` pot fi listele întregi; se filtrează aici.
 */
export function fin(
  party: Side,
  partener: string,
  sits: Sit[],
  miscari: Miscare[],
  alocari: Alocare[],
  garPct: (s: Sit) => number = () => 0
): Fin {
  const k = cheie(partener)
  const rows: FinRow[] = sits
    .filter((s) => s.party === party && cheie(s.partener) === k && s.stare === 'semnata')
    .sort((a, b) => a.date.localeCompare(b.date) || a.nr - b.nr)
    .map((s) => {
      const pct = garPct(s)
      const gar = r2((s.val * pct) / 100)
      return { ...s, pct, gar, dePlata: r2(s.val - gar), platit: 0, dedus: 0, rest: 0, din: [] }
    })
  const by = new Map(rows.map((r) => [r.id, r]))
  const rest = (r: FinRow) => r2(r.dePlata - r.platit - r.dedus)
  const pune = (r: FinRow | undefined, v: number, camp: 'platit' | 'dedus', text: string, aloc?: string) => {
    if (!r) return 0
    const a = r2(Math.min(v, Math.max(0, rest(r))))
    if (a > 0) {
      r[camp] = r2(r[camp] + a)
      r.din.push({ text, v: a, camp, aloc })
    }
    return a
  }

  const mv = miscari
    .filter((m) => m.party === party && cheie(m.partener) === k)
    .sort((a, b) => a.data.localeCompare(b.data))
  const left = new Map<string, number>()
  // întâi tot ce a așezat omul cu mâna lui
  for (const m of mv) {
    let v = m.suma
    for (const a of alocari)
      if (a.miscare_id === m.id) v = r2(v - pune(by.get(a.sit_id), Math.min(a.suma, v), m.kind === 'deducere' ? 'dedus' : 'platit', eticheta(m), a.id))
    left.set(m.id, v)
  }
  // apoi restul plăților, pe cele mai vechi situații
  let avans = 0
  const ded: Fin['ded'] = []
  for (const m of mv) {
    let v = left.get(m.id) ?? 0
    if (m.kind === 'deducere') {
      ded.push({ ...m, ramas: v })
      continue
    }
    for (const r of rows) {
      if (v <= 0) break
      v = r2(v - pune(r, v, 'platit', eticheta(m)))
    }
    avans = r2(avans + v)
  }
  for (const r of rows) r.rest = rest(r)
  const s = (f: (r: FinRow) => number) => r2(rows.reduce((a, r) => a + f(r), 0))
  return {
    rows,
    plati: mv.filter((m) => m.kind === 'plata'),
    ded,
    avans,
    tot: {
      val: s((r) => r.val),
      gar: s((r) => r.gar),
      platit: s((r) => r.platit),
      dedus: s((r) => r.dedus),
      rest: s((r) => r.rest),
      dedRamas: r2(ded.reduce((a, d) => a + d.ramas, 0)),
      n: rows.filter((r) => r.rest > 0).length,
    },
  }
}

export type TonBani = 'pos' | 'warn' | 'neg' | 'info' | 'neutral'

/** Starea unei situații. O pune aplicația, din bani; omul doar semnează. */
export function stareSit(s: Sit, r: FinRow | undefined): { text: string; tone: TonBani } {
  if (s.stare !== 'semnata' || !r) return { text: 'Ciornă', tone: 'neutral' }
  const cl = s.party === 'client'
  if (r.rest <= 0) return { text: cl ? 'Încasat' : 'Plătit', tone: 'pos' }
  if (r.platit + r.dedus > 0) return { text: 'Parțial', tone: 'warn' }
  if (!s.facturaNr) return { text: cl ? 'De facturat' : 'Nefacturat', tone: 'info' }
  return { text: cl ? 'Neîncasat' : 'Neplătit', tone: 'neg' }
}

/** Unde a ajuns o situație: ciornă → semnată → facturată → plătită (încasată). */
export type Stadiu = 'ciorna' | 'semnata' | 'facturata' | 'platita'
export function stadiu(s: Sit, r: FinRow | undefined): Stadiu {
  if (s.stare !== 'semnata' || !r) return 'ciorna'
  if (r.rest <= 0) return 'platita'
  return s.facturaNr ? 'facturata' : 'semnata'
}

/** Cifrele unui job pe o parte. Aceleași la orice nivel; în sus doar se adună. */
export interface Cifre {
  contract: number
  produs: number
  masurat: number
  /** în lucru: produs și încă nepus într-o situație */
  wip: number
  /** valoarea situațiilor semnate */
  sem: number
  /** de încasat (beneficiar) sau de plătit (subcontractor) */
  rest: number
  /** câte situații mai au rest */
  n: number
  /** semnat, cu rest, dar fără factură */
  deFacturat: number
}

export const ZERO: Cifre = { contract: 0, produs: 0, masurat: 0, wip: 0, sem: 0, rest: 0, n: 0, deFacturat: 0 }

/**
 * @param baza contractul și produsul la zi, din tracker sau din job
 * @param sits toate situațiile jobului pe partea asta, și ciornele
 * @param rows rândurile lor din contul partenerului
 */
export function cifre(baza: { contract: number; produs: number }, sits: Sit[], rows: FinRow[]): Cifre {
  const masurat = r2(sits.reduce((a, s) => a + s.val, 0))
  const produs = Math.max(baza.produs, masurat)
  return {
    contract: baza.contract,
    produs,
    masurat,
    wip: r2(produs - masurat),
    sem: r2(rows.reduce((a, r) => a + r.val, 0)),
    rest: r2(rows.reduce((a, r) => a + r.rest, 0)),
    n: rows.filter((r) => r.rest > 0).length,
    deFacturat: r2(rows.reduce((a, r) => a + (r.rest > 0 && !r.facturaNr ? r.val : 0), 0)),
  }
}

export function aduna(l: (Cifre | null)[]): Cifre {
  const t = { ...ZERO }
  for (const x of l) {
    if (!x) continue
    for (const key of Object.keys(t) as (keyof Cifre)[]) t[key] = r2(t[key] + x[key])
  }
  return t
}

/**
 * Banii beneficiarului pe un proiect (sau pe mai multe): aceleași cifre ca în
 * „Situații de lucrări", plus ce e facturat și neîncasat și garanțiile reținute.
 * De aici își ia cifrele și lista de proiecte.
 */
export interface BaniClient {
  contract: number
  produs: number
  masurat: number
  /** în lucru: produs și încă nepus într-o situație */
  wip: number
  semnat: number
  /** semnat, cu rest, fără factură */
  deFacturat: number
  /** facturat și încă neîncasat */
  neincasat: number
  /** vârsta medie a restului facturat (zile de la factură), ponderată cu restul */
  varsta: number | null
  garantii: number
}

export const BANI_ZERO: BaniClient = { contract: 0, produs: 0, masurat: 0, wip: 0, semnat: 0, deFacturat: 0, neincasat: 0, varsta: null, garantii: 0 }

const zileIntre = (de: string, pana: string) =>
  Math.max(0, Math.round((Date.parse(pana + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000))

/**
 * @param c cifrele joburilor proiectului, adunate, pe partea beneficiarului
 * @param rows rândurile de bani ale situațiilor semnate ale acelorași joburi
 */
export function baniClient(c: Cifre, rows: FinRow[], today: string): BaniClient {
  const facturate = rows.filter((r) => r.rest > 0 && r.facturaNr)
  const neincasat = r2(facturate.reduce((a, r) => a + r.rest, 0))
  const pondere = facturate.reduce((a, r) => a + r.rest * zileIntre(r.facturaData ?? r.date, today), 0)
  return {
    contract: c.contract,
    produs: c.produs,
    masurat: c.masurat,
    wip: c.wip,
    semnat: c.sem,
    deFacturat: c.deFacturat,
    neincasat,
    varsta: neincasat > 0 ? Math.round(pondere / neincasat) : null,
    garantii: r2(rows.reduce((a, r) => a + r.gar, 0)),
  }
}

export function adunaBani(l: BaniClient[]): BaniClient {
  const t = { ...BANI_ZERO }
  let pondere = 0
  for (const x of l) {
    for (const k of ['contract', 'produs', 'masurat', 'wip', 'semnat', 'deFacturat', 'neincasat', 'garantii'] as const) t[k] = r2(t[k] + x[k])
    pondere += x.neincasat * (x.varsta ?? 0)
  }
  t.varsta = t.neincasat > 0 ? Math.round(pondere / t.neincasat) : null
  return t
}

/** Cât la sută din contract e produs, între 0 și 1. */
export const pctProdus = (x: { contract: number; produs: number }) => (x.contract > 0 ? Math.min(1, Math.max(0, x.produs / x.contract)) : 0)

/** Produsul la zi pe un tracker cu prețuri: pe fiecare linie, cel mai mare dintre executat și măsurat. */
export function produsModel(s: SitModel, side: Side): number {
  let v = linesOf(s, side).reduce((a, l) => a + r2(Math.max(s.earned(side, l.id), masCum(s, side, l.id)) * l.pret[side]), 0)
  if (side === 'client') v += s.adit.reduce((a, x) => a + r2(Math.max(s.aditExec(x.id), masAditCum(s, x.id)) * x.pu), 0)
  return r2(v)
}

/** Lucrările dintr-o măsurătoare, cu denumirea din ofertă. */
export function lucrariMas(s: SitModel, side: Side, x: Pick<Measurement, 'lines' | 'adit'>): Lucrare[] {
  const out: Lucrare[] = []
  for (const l of linesOf(s, side)) {
    const q = x.lines[l.id] ?? 0
    if (q) out.push({ den: l.den, um: l.um, cant: q, pret: l.pret[side], val: r2(q * l.pret[side]) })
  }
  if (side === 'client')
    for (const a of s.adit) {
      const q = x.adit[a.id] ?? 0
      if (q) out.push({ den: a.label, um: a.um, cant: q, pret: a.pu, val: r2(q * a.pu) })
    }
  return out
}

// ── Facturile din P&L (0060) ──────────────────────────────────────────────

/** O factură pe care P&L o are pe un proiect: a noastră către client sau a unui subcontractor. */
export interface PnlFactura {
  projectId: string
  party: Side
  partener: string
  nr: string
  /** lei fără TVA */
  suma: number
  data: string | null
  /** data încasării sau a plății; null cât nu s-a făcut */
  dataPlata: string | null
  status: string
}

/** Numărul facturii fără serie, spații și zerouri din față: „F 0412", „SOC412" și „412" sunt aceeași factură. */
export function cheieFactura(nr: string): string {
  const cifre = nr.replace(/\D/g, '').replace(/^0+/, '')
  return cifre || nr.replace(/[^a-z0-9]/gi, '').toUpperCase()
}

const numeFirma = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(s\.?\s?r\.?\s?l\.?|s\.?\s?a\.?|srl|sa)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Același subcontractor, scris cu sau fără „S.R.L.", cu majuscule sau fără. */
export function aceeasiFirma(a: string, b: string): boolean {
  const x = numeFirma(a)
  const y = numeFirma(b)
  return !!x && !!y && (x.includes(y) || y.includes(x))
}

/**
 * Factura situației în P&L: același proiect, aceeași parte, același număr.
 * La subcontractori se cere și același nume, fiindcă doi furnizori pot avea același număr.
 */
export function gasesteInPnl(
  s: { party: Side; partener: string; facturaNr?: string | null },
  projectId: string,
  facturi: PnlFactura[]
): PnlFactura | undefined {
  if (!s.facturaNr?.trim()) return undefined
  const k = cheieFactura(s.facturaNr)
  return facturi.find(
    (f) => f.projectId === projectId && f.party === s.party && cheieFactura(f.nr) === k && (s.party === 'client' || aceeasiFirma(f.partener, s.partener))
  )
}

/** P&L spune că banii au intrat sau au plecat. */
export const pnlPlatita = (f: PnlFactura) => f.status === 'Încasat' || f.status === 'Plătit'

/** Textul mișcării înregistrate din P&L; după el se vede că a fost deja înregistrată. */
export const docDinPnl = (f: PnlFactura) => `Factura ${f.nr} · din P&L`

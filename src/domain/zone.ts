// Trackerul „Zone" (primul: traseul Magistrală → PT3 → PT2, Termoficare
// București). Lucrul e împărțit pe zone (copci, săpături, racorduri); fiecare
// zonă are o listă de lucrări. Regulile:
//  1. O lucrare e gata sau nu. În grilă primește un 1 în ziua în care s-a
//     terminat; fără zi = „Executat anterior". O singură zi pe lucrare.
//  2. Progresul se NUMĂRĂ: lucrări gata / toate lucrările. Zona e gata când
//     toate lucrările ei sunt gata.
//  3. Provizoratul are câte o lucrare pe tronson (M1…M14), cu „În lucru".
//  4. Lungimile tronsoanelor (cotele) se trec pe hartă, în metri.
import { tot, valOf, type Values } from './trackerV2'

export type ZSt = 'todo' | 'prog' | 'done'

export interface ZItem {
  id: string
  code: string
  name: string
  /** zona (cvr_tracker_points.location) */
  area: string
  /** ns / ip / done, ca la punctele trackerului v2 */
  status: 'ns' | 'ip' | 'done'
  extra: boolean
  sort_order: number
}

export interface ZConfig {
  titlu: string
  start: string
  /** desenul hărții („pt3") */
  harta: string
  zone: { id: string; name: string }[]
  situatii?: boolean
}

export const zKey = (code: string) => `z|${code}`
export const mKey = (seg: string) => `m|${seg}`
export const provCode = (seg: string) => `prov-${seg}`

/** Ziua în care s-a terminat: undefined = nu e gata, null = executat anterior. */
export function doneDay(v: Values, code: string): string | null | undefined {
  const x = valOf(v, zKey(code))
  if (x.ant) return null
  const d = Object.keys(x.d).sort()
  return d.length ? d[d.length - 1] : undefined
}
export const isDone = (v: Values, code: string) => tot(v, zKey(code)) > 0
export const itemSt = (v: Values, it: ZItem): ZSt => (isDone(v, it.code) ? 'done' : it.status === 'ip' ? 'prog' : 'todo')

export const areaItems = (items: ZItem[], area: string) =>
  items.filter((i) => i.area === area).sort((a, b) => a.sort_order - b.sort_order)

export function listSt(v: Values, list: ZItem[]): ZSt | 'none' {
  if (!list.length) return 'none'
  const d = list.filter((i) => isDone(v, i.code)).length
  if (d === list.length) return 'done'
  return d > 0 || list.some((i) => itemSt(v, i) === 'prog') ? 'prog' : 'todo'
}

/** Zonele care au lucrări, în ordinea din config. */
export function zones(cfg: ZConfig, items: ZItem[]) {
  return cfg.zone.map((z) => ({ z, l: areaItems(items, z.id) })).filter((x) => x.l.length)
}

export function progres(v: Values, items: ZItem[]) {
  const n = items.length
  const d = items.filter((i) => isDone(v, i.code)).length
  return { d, n, p: n ? d / n : 0 }
}

/** Măsurătoarea unui tronson, în metri (null = necompletat). */
export function meas(v: Values, seg: string): number | null {
  const x = valOf(v, mKey(seg))
  return x.ant ? x.ant : null
}

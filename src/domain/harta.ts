// Trackerul pe hartă (primul: Termoficare PT2-PT3). Lucrarea e desenată ca o
// schiță cu zone (copci, săpături, racorduri); fiecare zonă are lista ei de
// lucrări, iar fiecare lucrare e neîncepută, în lucru sau gata.
// De-a lungul traseului sunt tronsoane măsurate (M1, M2…), fiecare cu o cotă
// în metri și cu o lucrare de provizorat.
import type { Stare } from './tracker'

export type Pt = [number, number]

export type Zone =
  | { t: 'r'; x: number; y: number; w: number; h: number }
  | { t: 'c'; cx: number; cy: number; r: number }
  | { t: 's'; c: Pt; pts: Pt[] }

export interface HartaArea {
  id: string
  sheet: number
  name: string
  zone: Zone | null
  /** unde stă eticheta zonei pe hartă */
  tag: Pt
}

export interface HartaSeg {
  id: string
  sheet: number
  a: Pt
  b: Pt
  note: string
  desc: string
  dimOff: number
}

/** Desenul unei lucrări: părțile fixe vin gata desenate, zonele și tronsoanele se colorează după stare. */
export interface HartaScene {
  w: number
  h: number
  frames: { label: string; x: number; y: number; w: number; h: number }[]
  sheets: Record<string, string>
  svgUnder: string
  svgPipes: string
  svgBoxes: string
  svgLabels: string
  areas: HartaArea[]
  segs: HartaSeg[]
  provChains: Pt[][]
  provOff: number
  provColor: string
  provLabel: string
  provTitle: string
  provDone: string
  pipeLegend: { label: string; color: string }[]
}

export interface HartaItem {
  id: string
  area: string
  code: string
  label: string
  sort_order: number
  status: Stare
  done_on: string | null
  extra: boolean
}

export type StareZona = Stare | 'none'

export const ZONA_LABEL: Record<StareZona, string> = {
  ns: 'Neînceput',
  ip: 'În lucru',
  done: 'Finalizat',
  none: 'Fără lucrări',
}

export function areaItems(items: HartaItem[], area: string): HartaItem[] {
  return items.filter((i) => i.area === area).sort((a, b) => a.sort_order - b.sort_order)
}

/** Zona e gata când toate lucrările ei sunt gata; în lucru dacă a început măcar una. */
export function areaStatus(list: HartaItem[]): StareZona {
  if (!list.length) return 'none'
  const d = list.filter((i) => i.status === 'done').length
  if (d === list.length) return 'done'
  return d > 0 || list.some((i) => i.status === 'ip') ? 'ip' : 'ns'
}

/** Lucrarea de provizorat a unui tronson are codul „prov-M1". */
export const provCode = (segId: string) => `prov-${segId}`

export function progress(items: HartaItem[]): { done: number; total: number; pct: number } {
  const done = items.filter((i) => i.status === 'done').length
  return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 }
}

/** Punctul de pe marginea zonei cel mai apropiat de etichetă (de acolo pleacă linia spre etichetă). */
export function nearZone(z: Zone | null, x: number, y: number): Pt {
  if (!z) return [x, y]
  if (z.t === 's') return z.c
  if (z.t === 'c') {
    const dx = x - z.cx
    const dy = y - z.cy
    const L = Math.hypot(dx, dy) || 1
    return [z.cx + (dx / L) * z.r, z.cy + (dy / L) * z.r]
  }
  return [Math.max(z.x, Math.min(x, z.x + z.w)), Math.max(z.y, Math.min(y, z.y + z.h))]
}

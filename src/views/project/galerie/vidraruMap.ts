// Desenul galeriei de cabluri de la CHE Vidraru, ca în fișierul lui Alex: scara
// în pantă cu odihnele 0-25, apoi coborârea (26) și tunelul orizontal (27).
// Plin verde = secțiune gata, hașurat = în lucru, alb = neîncepută. O bulină pe
// lucrare: plină = gata pe secțiune, contur gros = începută.
import type { Stare } from '../../../domain/tracker'

export const W = 2760
export const H = 950
const MH = 78
const SL = 0.3
const STEP = 92
const WALL = '#2E343B'

type Pt = [number, number]
const f1 = (v: number) => (Math.round(v * 10) / 10).toString()
const PT = (a: Pt[]) => a.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ')
const yl = (x: number) => 150 + (x - 122) * SL
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const P: Pt[] = [[30, 150]]
for (let i = 1; i <= 25; i++) {
  const x = 200 + (i - 1) * STEP
  P[i] = [x, yl(x)]
}
const CX = [2508, 2586]
const TY = [520, 598]
P[26] = [CX[1], yl(CX[1])]
P[27] = [CX[0], TY[0]]
P[28] = [2726, TY[0]]
const up = (p: Pt): Pt => [p[0], p[1] - MH]
const band = (l: Pt[]) => l.concat(l.map(up).reverse())
const MO: Pt[] = [
  [CX[0], yl(CX[0]) - MH],
  [CX[1], yl(CX[1]) - MH],
]

const SHAPE: Record<string, Pt[]> = {
  o0: band([P[0], [122, 150], P[1]]),
  o26: [MO[0], MO[1], [CX[1], TY[1]], [CX[0], TY[1]]],
  o27: [P[27], P[28], [P[28][0], TY[1]], [CX[0], TY[1]]],
}
for (let i = 1; i <= 25; i++) SHAPE['o' + i] = band([P[i], P[i + 1]])

type Al = 'middle' | 'end' | 'start'
const DOT: Record<string, [number, number, Al]> = {
  o0: [115, 170, 'middle'],
  o26: [CX[0] - 14, 690, 'end'],
  o27: [CX[1] + 14, TY[1] + 18, 'start'],
}
for (let i = 1; i <= 25; i++) {
  const a = P[i]
  const b = P[i + 1]
  DOT['o' + i] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 20, 'middle']
}

export interface MapSec {
  id: string
  name: string
  st: Stare
  dots: { label: string; st: Stare }[]
  note: boolean
}

const ST: Record<Stare, string> = { done: 'gata', ip: 'în lucru', ns: 'neîncepută' }

function dots(s: MapSec): string {
  const [x, y, al] = DOT[s.id] ?? [0, 0, 'middle']
  const per = 9
  const gap = 9.6
  const n = s.dots.length
  let o = ''
  for (let i = 0; i < n; i++) {
    const ln = Math.floor(i / per)
    const k = Math.min(per, n - ln * per)
    const j = i % per
    const x0 = al === 'middle' ? x - ((k - 1) * gap) / 2 : al === 'end' ? x - (k - 1) * gap : x
    const st = s.dots[i].st
    o += `<circle cx="${f1(x0 + j * gap)}" cy="${f1(y + ln * 10)}" r="3.4" fill="${st === 'done' ? '#4C8FD6' : '#fff'}" stroke="${st === 'ns' ? '#9C9E92' : '#4C8FD6'}" stroke-width="${st === 'ip' ? 2 : 1.1}"><title>${esc(s.dots[i].label)}: ${ST[st]}</title></circle>`
  }
  if (s.note) {
    const k = Math.min(per, n)
    const xe = al === 'middle' ? x + ((k - 1) * gap) / 2 : al === 'end' ? x : x + (k - 1) * gap
    o += `<text x="${f1(xe + 8)}" y="${f1(y + 4)}" font-size="12" fill="#6B6E63">✎</text>`
  }
  return o
}

export function buildMap(ss: MapSec[], sel: string | null): string {
  let s =
    `<defs><pattern id="gGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#E5E4DA" stroke-width="1"/></pattern>` +
    `<pattern id="gHat" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#FBEFD3"/><rect width="3.5" height="9" fill="#E0A63B"/></pattern></defs>` +
    `<rect x="0" y="10" width="${W}" height="${H}" fill="#F6F5EF"/><rect x="0" y="10" width="${W}" height="${H}" fill="url(#gGrid)"/>` +
    `<text x="${W - 30}" y="78" text-anchor="end" font-size="34" font-weight="700" letter-spacing="2.4" fill="#131A2B">CHE VIDRARU · REABILITARE GALERIE CABLURI</text>` +
    `<text x="${W - 30}" y="116" text-anchor="end" font-size="22" font-weight="500" letter-spacing="1" fill="#6A7180">ÎMPĂRȚIREA FRONTULUI DE LUCRU ÎN ZONE</text>`
  let dts = ''
  for (const g of ss) {
    const fill = g.st === 'done' ? '#4CA574' : g.st === 'ip' ? 'url(#gHat)' : '#fff'
    const shape = SHAPE[g.id]
    if (!shape) continue
    dts += dots(g)
    s += `<g class="hit" data-sec="${g.id}" aria-label="${esc(g.name + ', ' + ST[g.st])}"><polygon points="${PT(shape)}" fill="${fill}" stroke="#131A2B" stroke-width="${sel === g.id ? 3 : 0}"/></g>`
  }
  const wl = (a: Pt[]) =>
    `<polyline points="${PT(a)}" fill="none" stroke="${WALL}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
  const ds = (a: Pt, b: Pt) =>
    `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${WALL}" stroke-width="3" stroke-dasharray="3 6" stroke-linecap="round"/>`
  s +=
    `<g pointer-events="none">` +
    wl([[30, 24], [30, 72], [122, 72], MO[0], P[27], P[28]]) +
    wl([P[0], [122, 150], P[26], [CX[1], TY[1]], [P[28][0], TY[1]]]) +
    wl([[30, 150], [30, 176], [122, 176]]) +
    ds(P[28], [P[28][0], TY[1]])
  const bl = (a: Pt, b: Pt) =>
    `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${WALL}" stroke-width="1.2" stroke-opacity=".4"/>`
  const nr = (t: number, x: number, y: number, an: Al = 'middle') =>
    `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${an}" font-size="17" font-weight="700" fill="#131A2B" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${t}</text>`
  for (let i = 1; i <= 25; i++) {
    const p = P[i]
    s += bl(p, up(p)) + `<rect x="${f1(p[0] - 3.5)}" y="${f1(p[1] - 9)}" width="7" height="9" fill="${WALL}"/>` + nr(i, p[0], p[1] - 17)
  }
  s +=
    bl(MO[0], MO[1]) +
    bl([CX[0], TY[1]], [CX[1], TY[1]]) +
    nr(0, 40, 133, 'start') +
    nr(26, CX[1] - 12, P[26][1] - 22, 'end') +
    nr(27, CX[0] + 12, TY[0] + 24, 'start') +
    nr(28, P[28][0] - 12, TY[0] + 24, 'end') +
    `<text x="${CX[1] + 14}" y="708" font-size="15" font-weight="600" fill="#6A7180">Tunel orizontal</text>` +
    dts +
    `</g>`
  return s
}

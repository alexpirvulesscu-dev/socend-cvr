// Harta traseului Magistrală → PT3 → PT2 (Termoficare București): schiță fără
// scară, cu zonele de lucru, conductele tur/retur, punctele fixe, cotele
// tronsoanelor (M1…M14) și provizoratul. Geometria vine din trackerul primit
// de la Alex (07.12.2026); aici doar se desenează, ca text SVG, după stare.
// Tot textul scris de oameni trece prin `esc`.

type P = [number, number]
type Zone =
  | { t: 'r'; x: number; y: number; w: number; h: number }
  | { t: 'c'; cx: number; cy: number; r: number }
  | { t: 's'; c: P; pts: P[] }

export interface Area {
  id: string
  sheet: 0 | 1 | 2
  name: string
  zone: Zone | null
  tag: P
}

export interface Seg {
  id: string
  sheet: 1 | 2
  a: P
  b: P
  note: string
}

export type St = 'todo' | 'prog' | 'done' | 'none'

/** Ce trebuie să știe harta despre fiecare zonă și tronson. */
export interface MapState {
  area: (id: string) => { name: string; st: St; dots: ('done' | 'prog' | 'todo')[]; pct: number; note: boolean }
  prov: (seg: string) => St
  meas: (seg: string) => number | null
  selArea: string | null
  selSeg: string | null
  cote: boolean
  provOnly: boolean
}

export const W = 2540
export const H = 2010
const S1 = 0.65
const S = 1.7
const X0 = 1760
const Y0 = 640
const P1 = (x: number, y: number): P => [X0 + (x - 100) * S1, Y0 + (y - 880) * S1]
const P2 = (x: number, y: number): P => [X0 + (x - 1000) * S, Y0 + (y - 120) * S]
const R1 = (x: number, y: number, w: number, h: number): Zone => {
  const [a, b] = P1(x, y)
  return { t: 'r', x: a, y: b, w: w * S1, h: h * S1 }
}
const R2 = (x: number, y: number, w: number, h: number): Zone => {
  const [a, b] = P2(x, y)
  return { t: 'r', x: a, y: b, w: w * S, h: h * S }
}
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

export const AREAS: Area[] = [
  { id: 'rac-mag', sheet: 1, name: 'Racord Magistrală', zone: R1(968, 528, 104, 264), tag: [2400, 650] },
  { id: 'p1-c1', sheet: 1, name: 'Copca 1', zone: R1(885, 560, 75, 190), tag: [2420, 330] },
  { id: 'p1-s1', sheet: 1, name: 'Săpătură liră 1', zone: R1(410, 525, 290, 230), tag: [2100, 650] },
  {
    id: 'p1-cv',
    sheet: 1,
    name: 'Cămin vane PT3',
    zone: (() => {
      const [a, b] = P1(225, 655)
      return { t: 'c' as const, cx: a, cy: b, r: 80 * S1 }
    })(),
    tag: [1600, 520],
  },
  { id: 'rac-pt3', sheet: 1, name: 'Racord PT3', zone: R1(28, 48, 364, 134), tag: [2070, 143] },
  { id: 'p2-c2', sheet: 2, name: 'Copca 2', zone: R2(975, 148, 75, 52), tag: P2(760, 150) },
  { id: 'p2-c3', sheet: 2, name: 'Copca 3', zone: R2(815, 205, 55, 75), tag: P2(860, 335) },
  { id: 'p2-s1', sheet: 2, name: 'Săpătura 1', zone: R2(614, 250, 62, 148), tag: P2(492, 318) },
  {
    id: 'p2-s2',
    sheet: 2,
    name: 'Săpătura 2 (liră)',
    zone: {
      t: 's',
      c: P2(520, 446),
      pts: (
        [
          [618, 398], [674, 398], [674, 470], [596, 470], [596, 496],
          [504, 496], [504, 470], [366, 470], [366, 412], [618, 412],
        ] as P[]
      ).map((p) => P2(...p)),
    },
    tag: P2(770, 505),
  },
  { id: 'p2-c4', sheet: 2, name: 'Copca 4', zone: R2(356, 474, 72, 30), tag: P2(250, 372) },
  { id: 'p2-c5', sheet: 2, name: 'Copca 5', zone: R2(322, 502, 72, 62), tag: P2(570, 648) },
  { id: 'p2-c6', sheet: 2, name: 'Copca 6', zone: R2(245, 545, 57, 60), tag: P2(430, 648) },
  { id: 'p2-c7', sheet: 2, name: 'Copca 7', zone: R2(176, 545, 52, 60), tag: P2(205, 470) },
  { id: 'p2-cap8', sheet: 2, name: 'Capac lângă C8', zone: R2(96, 546, 52, 52), tag: P2(62, 470) },
  { id: 'p2-c8', sheet: 2, name: 'Copca 8', zone: R2(90, 604, 66, 44), tag: P2(290, 640) },
  { id: 'p2-c9', sheet: 2, name: 'Copca 9', zone: R2(128, 662, 78, 62), tag: P2(335, 745) },
  { id: 'rac-pt2', sheet: 2, name: 'PT2 racord + capace', zone: R2(108, 816, 166, 86), tag: P2(420, 855) },
  { id: 'gen', sheet: 0, name: 'Provizorat', zone: null, tag: [170, 560] },
]

function offsetPts(p: P[], d: number): P[] {
  const N: P[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0]
    const dy = p[i + 1][1] - p[i][1]
    const L = Math.hypot(dx, dy)
    N.push([dy / L, -dx / L])
  }
  return p.map((v, i) => {
    if (i === 0) return [v[0] + N[0][0] * d, v[1] + N[0][1] * d]
    if (i === p.length - 1) {
      const n = N[i - 1]
      return [v[0] + n[0] * d, v[1] + n[1] * d]
    }
    const a = N[i - 1]
    const b = N[i]
    let mx = a[0] + b[0]
    let my = a[1] + b[1]
    const ml = Math.hypot(mx, my) || 1
    mx /= ml
    my /= ml
    const c = mx * a[0] + my * a[1]
    return [v[0] + (mx * d) / c, v[1] + (my * d) / c]
  })
}

const T1 = ([[980, 600], [666, 600], [666, 556], [604, 556], [604, 600], [100, 600], [100, 880]] as P[]).map((p) => P1(...p))
const R1p = ([[980, 720], [666, 720], [666, 676], [604, 676], [604, 720], [163, 720], [163, 880]] as P[]).map((p) => P1(...p))
const T1b = ([[260, 600], [260, 170]] as P[]).map((p) => P1(...p))
const R1b = ([[210, 720], [210, 170]] as P[]).map((p) => P1(...p))
const T2 = (
  [
    [1000, 120], [1000, 230], [640, 230], [640, 430], [562, 430], [562, 458], [538, 458], [538, 430],
    [380, 430], [380, 500], [320, 560], [110, 560], [110, 650], [180, 720], [180, 826],
  ] as P[]
).map((p) => P2(...p))
const R2p = offsetPts(T2, 24 * S)
const COTS: [P, string, 'l' | 'r'][] = [
  [P1(100, 600), 'cot negru · reducție', 'l'],
  [T2[1], 'cot 135° negru', 'r'],
  [T2[2], 'cot 90°', 'l'],
  [T2[3], 'cot 90°', 'l'],
  [T2[6], 'cot 90°', 'l'],
  [T2[5], 'cot 90°', 'r'],
  [T2[9], 'cot 135° + manșon art.', 'r'],
  [T2[11], 'cot 62°', 'l'],
  [T2[12], 'cot 62°', 'l'],
  [T2[13], 'cot 67°', 'r'],
]
const FIX: { p: P[]; t: string }[] = [
  { p: [P1(430, 600), P1(430, 720)], t: 'Punct fix DN150' },
  { p: [P2(272, 560), P2(272, 584)], t: 'Punct fix DN125' },
]

export const SEGS: Seg[] = (() => {
  const out: Seg[] = []
  const add = (a: P, b: P, sheet: 1 | 2, note: string) => out.push({ id: `M${out.length + 1}`, sheet, a, b, note })
  const k1: [P, P, string][] = [
    [[980, 600], [260, 600], 'include liră DN150'],
    [[260, 600], [100, 600], ''],
    [[100, 600], [100, 880], 'cămin PT3 → spre PT2'],
  ]
  k1.forEach(([a, b, n]) => add(P1(...a), P1(...b), 1, n))
  const k2 = [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14]
  for (let i = 0; i < k2.length - 1; i++) add(T2[k2[i]], T2[k2[i + 1]], 2, k2[i] === 3 ? 'include liră DN125' : '')
  add(T1b[0], T1b[1], 1, 'racord PT3')
  return out
})()

/** „între Copca 1 și Săpătură liră 1": zonele cele mai apropiate de capete. */
export function segDesc(g: Seg, nameOf: (id: string) => string): string {
  const near = (p: P) => {
    let best: Area | null = null
    let bd = 1e9
    for (const a of AREAS) {
      if (a.sheet !== g.sheet || !a.zone) continue
      const z = a.zone
      const c: P = z.t === 'c' ? [z.cx, z.cy] : z.t === 's' ? z.c : [z.x + z.w / 2, z.y + z.h / 2]
      const d = Math.hypot(c[0] - p[0], c[1] - p[1])
      if (d < bd) {
        bd = d
        best = a
      }
    }
    return best ? nameOf(best.id) : ''
  }
  const x = near(g.a)
  const y = near(g.b)
  return x && y && x !== y ? `între ${x} și ${y}` : x || y
}

// ── desenul ─────────────────────────────────────────────────────────────

export const ST_LABEL: Record<St, string> = { todo: 'Neînceput', prog: 'În lucru', done: 'Finalizat', none: 'Fără lucrări' }
const ST_HEX: Record<St, string> = { todo: '#D6D4CB', prog: '#D97757', done: '#1A8F4F', none: '#D6D4CB' }
const ST_TX: Record<St, string> = { todo: '#6A7180', prog: '#B0502F', done: '#1A8F4F', none: '#9AA0A8' }
const ST_LINE: Record<St, string> = { todo: '#9AA0A8', prog: '#D97757', done: '#1A8F4F', none: '#D6D4CB' }
const FONT = "Inter, 'SF Pro Text', Arial, sans-serif"
const MONO = "'SF Mono', Menlo, monospace"

export const esc = (s: string) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const fmtN = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
const pts = (a: P[]) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')

function pipe(p: P[], core: string): string {
  return (
    `<polyline points="${pts(p)}" fill="none" stroke="#2E343B" stroke-width="19" stroke-linejoin="round"/>` +
    `<polyline points="${pts(p)}" fill="none" stroke="${core}" stroke-width="9" stroke-linejoin="round"/>` +
    `<polyline points="${pts(p)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2" stroke-linejoin="round" transform="translate(-1.5,-1.5)"/>`
  )
}
function nearZone(z: Zone | null, x: number, y: number): P {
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
function zoneShape(z: Zone, attrs: string): string {
  if (z.t === 's') return `<polygon points="${pts(z.pts)}" ${attrs}/>`
  return z.t === 'c'
    ? `<circle cx="${z.cx}" cy="${z.cy}" r="${z.r}" ${attrs}/>`
    : `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="6" ${attrs}/>`
}
function box(x: number, y: number, w: number, h: number, label: string): string {
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#D9DCD8" stroke="#2E343B" stroke-width="3"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#conc)"/>` +
    `<text x="${x + 16}" y="${y + h / 2 + 8}" font-family="${FONT}" font-size="24" font-weight="800" fill="#16181C">${esc(label)}</text>`
  )
}

const DEFS = `<defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#E5E4DA" stroke-width="1"/></pattern>
<pattern id="soil" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="12" stroke="#7C6A52" stroke-opacity=".22" stroke-width="2"/></pattern>
<pattern id="conc" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#2E343B" stroke-opacity=".08" stroke-width="2"/></pattern></defs>
<rect width="${W}" height="${H}" fill="#F6F5EF"/><rect width="${W}" height="${H}" fill="url(#grid)"/>`

/** Cotele: paralele cu fiecare tronson, pe partea din afară, cu liniuțe la capete. */
function dims(s: MapState): string {
  let out = ''
  const ink = '#43463F'
  for (const g of SEGS) {
    const dx = g.b[0] - g.a[0]
    const dy = g.b[1] - g.a[1]
    const L = Math.hypot(dx, dy)
    if (L < 2) continue
    const u: P = [dx / L, dy / L]
    const o: P = [-dy / L, dx / L]
    const d = g.sheet === 1 ? 48 : 44
    const e0 = 13
    const A: P = [g.a[0] + o[0] * d, g.a[1] + o[1] * d]
    const B: P = [g.b[0] + o[0] * d, g.b[1] + o[1] * d]
    const M = lerp(A, B, 0.5)
    const v = s.meas(g.id)
    const set = v !== null
    const txt = set ? `${g.id} · ${fmtN(v)} m` : g.id
    const fs = 12
    const w = txt.length * fs * 0.62 + 16
    const h = fs + 10
    let lx = M[0]
    let ly = M[1]
    let lead = ''
    if (L < w + 24) {
      lx = M[0] + o[0] * (w / 2 + 12)
      ly = M[1] + o[1] * (h / 2 + 12)
      lead = `<line x1="${M[0]}" y1="${M[1]}" x2="${lx}" y2="${ly}" stroke="${ink}" stroke-width="1"/>`
    }
    const sel = s.selSeg === g.id
    const col = sel ? '#2C5A82' : ink
    const sw = sel ? 2.4 : 1.4
    const tick = (p: P) =>
      `<line x1="${p[0] - (u[0] + o[0]) * 6}" y1="${p[1] - (u[1] + o[1]) * 6}" x2="${p[0] + (u[0] + o[0]) * 6}" y2="${p[1] + (u[1] + o[1]) * 6}" stroke="${col}" stroke-width="${sw + 0.8}"/>`
    const ext = (p: P) =>
      `<line x1="${p[0] + o[0] * e0}" y1="${p[1] + o[1] * e0}" x2="${p[0] + o[0] * (d + 8)}" y2="${p[1] + o[1] * (d + 8)}" stroke="${col}" stroke-width="1"/>`
    out +=
      `<g class="hit" data-seg="${g.id}"><line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="transparent" stroke-width="22"/>` +
      ext(g.a) +
      ext(g.b) +
      `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${col}" stroke-width="${sw}"/>` +
      tick(A) +
      tick(B) +
      lead +
      `<rect x="${lx - w / 2}" y="${ly - h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${set ? '#16181C' : '#FFFFFF'}" stroke="${col}" stroke-width="${sel ? 2 : 1}"/>` +
      `<text x="${lx}" y="${ly + fs * 0.36}" text-anchor="middle" font-family="${MONO}" font-size="${fs}" font-weight="600" fill="${set ? '#FFFFFF' : '#16181C'}">${esc(txt)}</text></g>`
  }
  return out
}

/** Provizoratul: linie punctată mov pe tot șanțul, câte un punct pe fiecare tronson. */
const PROV_CHAINS: P[][] = (() => {
  const c1 = ([[980, 600], [100, 600], [100, 880]] as P[]).map((p) => P1(...p)).concat([1, 2, 3, 8, 9, 10, 11, 12, 13, 14].map((i) => T2[i]))
  return [c1, T1b]
})()
const PD = 22
function provLayer(s: MapState, big: boolean): string {
  let out = ''
  for (const ch of PROV_CHAINS)
    out += `<polyline points="${pts(offsetPts(ch, -PD))}" fill="none" stroke="#8B5CF6" stroke-width="${big ? 5 : 3}" stroke-dasharray="${big ? '3 8' : '2 6'}" stroke-linecap="round" stroke-linejoin="round"/>`
  for (const g of SEGS) {
    const dx = g.b[0] - g.a[0]
    const dy = g.b[1] - g.a[1]
    const L = Math.hypot(dx, dy)
    if (L < 2) continue
    const o: P = [-dy / L, dx / L]
    const mid = lerp(g.a, g.b, 0.5)
    const m: P = [mid[0] + o[0] * PD, mid[1] + o[1] * PD]
    const st = s.prov(g.id)
    const c = ST_HEX[st]
    const sel = s.selSeg === g.id
    out += `<g class="hit" data-seg="${g.id}"><circle cx="${m[0]}" cy="${m[1]}" r="${big ? 16 : 9}" fill="transparent"/><circle cx="${m[0]}" cy="${m[1]}" r="${big ? 8 : 6}" fill="${c}" stroke="${sel ? '#16181C' : '#FFFFFF'}" stroke-width="${sel ? 3 : 2}"/>`
    if (big) {
      const t = `Provizorat ${g.id} · ${st === 'none' ? '—' : ST_LABEL[st]}`
      const w = t.length * 8.2 + 22
      const h = 28
      const lx = m[0] + o[0] * (w / 2 + 20)
      const ly = m[1] + o[1] * (h / 2 + 18)
      out += `<line x1="${m[0]}" y1="${m[1]}" x2="${lx}" y2="${ly}" stroke="${ST_LINE[st]}" stroke-width="1.5"/><rect x="${lx - w / 2}" y="${ly - h / 2}" width="${w}" height="${h}" rx="14" fill="${c}" stroke="${sel ? '#16181C' : 'none'}" stroke-width="2"/><text x="${lx}" y="${ly + 5}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="700" fill="${st === 'todo' || st === 'none' ? '#16181C' : '#FFFFFF'}">${esc(t)}</text>`
    }
    out += '</g>'
  }
  return out
}

function staticLayer(): string {
  let s =
    pipe(R1p, '#2456B8') + pipe(R1b, '#2456B8') + pipe(T1, '#D0362F') + pipe(T1b, '#D0362F') + pipe(R2p, '#2456B8') + pipe(T2, '#D0362F')
  {
    const [x, y] = P1(40, 60)
    s += box(x, y, 340 * S1, 110 * S1, 'PT3')
  }
  {
    const [x, y] = P1(980, 540)
    const w = 80 * S1
    const h = 240 * S1
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#D9DCD8" stroke="#2E343B" stroke-width="3"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#conc)"/><text x="${x + w / 2}" y="${y - 30}" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="700" fill="#16181C">CĂMIN</text><text x="${x + w / 2}" y="${y - 12}" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="700" fill="#16181C">MAGISTRALĂ</text>`
  }
  {
    const [x, y] = P2(118, 826)
    s += box(x, y, 146 * S, 66 * S, 'PT2')
  }
  const lbl = (p: P, t: string, fs: number, fill: string, mono = false) =>
    `<text x="${p[0]}" y="${p[1]}" ${mono ? 'text-anchor="middle" ' : ''}font-family="${mono ? MONO : FONT}" font-size="${fs}" ${mono ? 'letter-spacing="1.5"' : 'font-weight="700"'} fill="${fill}">${t}</text>`
  s += lbl(P1(560, 585), 'TUR', 13, '#B02A24') + lbl(P1(560, 760), 'RETUR', 13, '#1D4797')
  s += lbl(P2(800, 214), 'TUR', 15, '#B02A24') + lbl(P2(760, 286), 'RETUR', 15, '#1D4797')
  s += lbl(P1(770, 586), 'LIRĂ DN150', 13, '#43463F', true) + lbl(P2(550, 516), 'LIRĂ DN125', 14, '#43463F', true)
  for (const [p, t, side] of COTS) {
    const dx = side === 'l' ? -14 : 14
    s += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#16181C"/><text x="${p[0] + dx}" y="${p[1] - 14}" text-anchor="${side === 'l' ? 'end' : 'start'}" font-family="${MONO}" font-size="12" fill="#43463F">${t}</text>`
  }
  for (const f of FIX) {
    for (const p of f.p)
      s += `<g transform="translate(${p[0]},${p[1]})"><rect x="-10" y="-10" width="20" height="20" fill="#16181C"/><path d="M-5 -5L5 5M5 -5L-5 5" stroke="#fff" stroke-width="2.5"/></g>`
    const p = f.p[1]
    s += `<text x="${p[0]}" y="${p[1] + 32}" text-anchor="middle" font-family="${FONT}" font-size="12" font-weight="600" fill="#16181C">${f.t}</text>`
  }
  return s
}

const titles = `<text x="60" y="110" font-family="${FONT}" font-size="16" font-weight="600" letter-spacing="2" fill="#6B6E63">TRASEU TUR / RETUR · SOCEND CONSTRUCT</text>
<text x="60" y="162" font-family="${FONT}" font-size="46" font-weight="800" fill="#16181C">Magistrală → PT3 → PT2</text>
<text x="60" y="200" font-family="${FONT}" font-size="18" fill="#43463F">Un singur traseu continuu. Schiță fără scară, proporții după Google Earth.</text>
<text x="1720" y="44" font-family="${FONT}" font-size="14" font-weight="600" letter-spacing="2" fill="#6B6E63">PLANȘA 1 · DN150</text>
<text x="1720" y="76" font-family="${FONT}" font-size="24" font-weight="800" fill="#16181C">Magistrală → cămin PT3</text>
<text x="60" y="700" font-family="${FONT}" font-size="14" font-weight="600" letter-spacing="2" fill="#6B6E63">PLANȘA 2 · DN125 · CONTINUARE</text>
<text x="60" y="736" font-family="${FONT}" font-size="28" font-weight="800" fill="#16181C">Cămin PT3 → PT2</text>`

export function buildMap(s: MapState): string {
  if (s.provOnly)
    return (
      DEFS +
      `<text x="60" y="162" font-family="${FONT}" font-size="46" font-weight="800" fill="#16181C">Dezafectare provizorat</text>` +
      `<g opacity=".25">${staticLayer()}</g>` +
      provLayer(s, true)
    )
  let out = DEFS + titles
  for (const a of AREAS) {
    if (!a.zone) continue
    const x = s.area(a.id)
    const c = ST_HEX[x.st]
    out +=
      `<g class="hit" data-area="${a.id}">` +
      zoneShape(a.zone, `fill="${c}" fill-opacity="${x.st === 'todo' ? 0.32 : 0.18}"`) +
      zoneShape(a.zone, 'fill="url(#soil)"') +
      zoneShape(a.zone, `fill="none" stroke="${ST_LINE[x.st]}" stroke-width="${a.id === s.selArea ? 5 : 2.5}" stroke-dasharray="9 6"`) +
      '</g>'
  }
  out += staticLayer()
  out += provLayer(s, false)
  if (s.cote) out += dims(s)
  for (const a of AREAS) {
    const x = s.area(a.id)
    const c = ST_HEX[x.st]
    const tw = 200
    const th = 58
    const tx = a.tag[0] - tw / 2
    const ty = a.tag[1] - th / 2
    out += `<g class="hit" data-area="${a.id}">`
    if (a.zone) {
      const [nx, ny] = nearZone(a.zone, a.tag[0], a.tag[1])
      const ex = Math.max(tx, Math.min(nx, tx + tw))
      const ey = Math.max(ty, Math.min(ny, ty + th))
      out += `<line x1="${ex}" y1="${ey}" x2="${nx}" y2="${ny}" stroke="#2E343B" stroke-width="1.5"/><circle cx="${nx}" cy="${ny}" r="4" fill="#2E343B"/>`
    }
    const name = x.name.length > 19 ? `${x.name.slice(0, 18)}…` : x.name
    out +=
      `<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="10" fill="#FFFFFF" stroke="${ST_LINE[x.st]}" stroke-width="${a.id === s.selArea ? 4 : 2.5}"/><rect x="${tx}" y="${ty}" width="8" height="${th}" rx="3" fill="${c}"/>` +
      `<text x="${tx + 18}" y="${ty + 23}" font-family="${FONT}" font-size="16" font-weight="700" fill="#16181C">${esc(name)}</text>` +
      `<text x="${tx + tw - 10}" y="${ty + 23}" text-anchor="end" font-family="${FONT}" font-size="13" font-weight="700" fill="${ST_TX[x.st]}">${Math.round(x.pct * 100)}%</text>`
    const n = x.dots.length
    const step = Math.min(16, (tw - 70) / Math.max(1, n))
    x.dots.forEach((d, k) => {
      const cx = tx + 24 + k * step
      const cy = ty + 42
      out +=
        d === 'done'
          ? `<circle cx="${cx}" cy="${cy}" r="6" fill="#1A8F4F"/>`
          : d === 'prog'
            ? `<circle cx="${cx}" cy="${cy}" r="6" fill="#D97757"/>`
            : `<circle cx="${cx}" cy="${cy}" r="5.4" fill="#EEEDE5" stroke="#D8D7CC" stroke-width="1.4"/>`
    })
    if (!n) out += `<text x="${tx + 18}" y="${ty + 46}" font-family="${FONT}" font-size="12" fill="#6B6E63">fără lucrări</text>`
    if (x.note)
      out += `<rect x="${tx + tw - 50}" y="${ty + 34}" width="40" height="16" rx="8" fill="#EAF2EC"/><text x="${tx + tw - 30}" y="${ty + 46}" text-anchor="middle" font-family="${FONT}" font-size="10.5" font-weight="700" fill="#157A55">notă</text>`
    out += '</g>'
  }
  return out
}

// Harta desenată a trackerului PT Tudor Vladimirescu (config.harta = 'ptv'), după schița lui Alex:
// PT → cot → perete bloc → cămin CT1 → gură de vizitare → cămin CT2 → cămin C3 → Magistrală.
// Tur (roșu) și retur (albastru) de o parte și de alta a axului, provizoratul punctat (violet).
// Secțiunile măsurate se desenează la scară (7 px / m); cele nemăsurate au forma din schiță.
// Doar informativă: o apăsare pe secțiune deschide panoul ei.
import type { Segment, Stare } from '../../../domain/tracker'
import { isDoneRow, listSt, rowSt, stagesOf, wKey } from '../../../domain/trackerV2'
import type { T2 } from './state'

type P = [number, number]

/** Forma fiecărei secțiuni din schiță: pașii în px, partea etichetei, locul ei pe pas (0..1). */
const GEO: Record<string, { legs: P[]; side?: number; t?: number }> = {
  s1: {
    legs: [
      [280, 0],
      [0, 70],
      [140, 0],
      [0, -70],
    ],
    side: -1,
  },
  s2: {
    legs: [
      [150, 0],
      [0, -120],
      [160, 0],
    ],
  },
  s3: { legs: [[160, 0]] },
  s4: { legs: [[0, -160]] },
  s5: { legs: [[0, -160]] },
  s6: { legs: [[-240, -50]] },
  s7: { legs: [[0, -170]], t: 0.62 },
}
const K = 7
const MINPX = 70
const OFF = 38
const PG = 11
const MY = 26
const CORE: Record<Stare, string> = {
  ns: '#9AA0A8',
  ip: '#E0A63B',
  done: '#1A8F4F',
}
const TUR = '#D0362F'
const RET = '#2456B8'
const INK = '#2E343B'
const f1 = (v: number) => Math.round(v * 10) / 10
const PT = (a: P[]) => a.map((p) => `${f1(p[0])},${f1(p[1])}`).join(' ')
const n1 = (v: number) =>
  v.toLocaleString('ro-RO', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })

function layout(segs: Segment[]): P[][] {
  let p: P = [0, 0]
  return segs.map((s) => {
    const legs = GEO[s.code]?.legs ?? [[MINPX, 0]]
    const D = legs.reduce((t, l) => t + Math.hypot(l[0], l[1]), 0)
    const v = Number(s.length_m)
    const f = v > 0 ? Math.max(legs.length > 1 ? 280 : MINPX, v * K) / D : 1
    const pts: P[] = [p]
    for (const l of legs) {
      p = [p[0] + l[0] * f, p[1] + l[1] * f]
      pts.push(p)
    }
    return pts
  })
}

function offsetPts(p: P[], d: number): P[] {
  const N: P[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0]
    const dy = p[i + 1][1] - p[i][1]
    const L = Math.hypot(dx, dy) || 1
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
    const c = mx * a[0] + my * a[1] || 1
    return [v[0] + (mx * d) / c, v[1] + (my * d) / c]
  })
}

function Pipe({ p, core, w = 1 }: { p: P[]; core: string; w?: number }) {
  const q = PT(p)
  return (
    <>
      <polyline points={q} fill="none" stroke={INK} strokeWidth={15 * w} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={q} fill="none" stroke={core} strokeWidth={7 * w} strokeLinecap="round" strokeLinejoin="round" />
      <polyline
        points={q}
        fill="none"
        stroke="#fff"
        strokeOpacity={0.28}
        strokeWidth={1.6 * w}
        strokeLinejoin="round"
        transform="translate(-1.2,-1.2)"
      />
    </>
  )
}

export function PtvMap({ t, view, onSegment }: { t: T2; view: string; onSegment: (s: Segment) => void }) {
  const { data, values: v, model } = t
  const cfg = data.tracker.config
  const segs = data.segments
  if (segs.length < 7) return null
  const L = layout(segs)
  const wall = L[2][0]
  const E = L[6][1]
  const boxes: [P, string, number][] = [
    [L[3][0], 'Cămin CT1', 1],
    [L[4][0], 'Gură de vizitare', 1],
    [L[5][0], 'Cămin CT2', 1],
    [L[6][0], 'Cămin C3', -1],
  ]
  const chain: P[] = [L[0][0]]
  for (const pts of L) for (let k = 1; k < pts.length; k++) chain.push(pts[k])
  const tur = offsetPts(chain, PG)
  const ret = offsetPts(chain, -PG)
  const minX = -112
  let maxX = E[0] + 340
  let minY = E[1] - MY - 84
  let maxY = wall[1] + 236
  for (const pts of L)
    for (const p of pts) {
      maxX = Math.max(maxX, p[0] + 240)
      maxY = Math.max(maxY, p[1] + 96)
      minY = Math.min(minY, p[1] - 84)
    }
  const vb = [minX, minY, maxX - minX, maxY - minY].map(f1)
  const pv = offsetPts([wall, L[3][0], L[4][0], L[5][0], L[6][0], E], OFF)
  const rowOf = (code: string, st: string) => model.byKey.get(wKey(code, st))
  const segSt = (s: Segment): Stare => listSt(stagesOf(cfg, s.kind).map((st) => rowSt(v, rowOf(s.code, st)!)))
  const withNotes = new Set(data.notes.map((n) => n.segment_code))

  // banda de stare sub conducte; voalul peste secțiunile fără lucrarea aleasă; etichetele deasupra
  const under: React.ReactNode[] = []
  const fade: React.ReactNode[] = []
  const tags: React.ReactNode[] = []
  let run: P[] | null = null
  segs.forEach((sc, i) => {
    const pts = L[i]
    const works = stagesOf(cfg, sc.kind)
    let bi = 0
    let bl = 0
    for (let k = 0; k < pts.length - 1; k++) {
      const l = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1])
      if (l > bl + 1e-6) {
        bl = l
        bi = k
      }
    }
    const a = pts[bi]
    const b = pts[bi + 1]
    const dx = (b[0] - a[0]) / bl
    const dy = (b[1] - a[1]) / bl
    const sd = GEO[sc.code]?.side ?? 1
    const tt = GEO[sc.code]?.t ?? 0.5
    const bx = a[0] + (b[0] - a[0]) * tt - dy * 48 * sd - (sd < 0 ? 30 : 0)
    const by = a[1] + (b[1] - a[1]) * tt + dx * 48 * sd - (sd < 0 ? 6 : 0)
    const len = Number(sc.length_m)
    const applies = view === 'all' || works.includes(view)
    const st: Stare = view === 'all' ? segSt(sc) : applies ? rowSt(v, rowOf(sc.code, view)!) : 'ns'
    const open = () => onSegment(sc)
    under.push(
      <polyline
        key={sc.code}
        points={PT(pts)}
        fill="none"
        stroke={CORE[st]}
        strokeWidth={58}
        strokeLinejoin="round"
        className={`cursor-pointer ${st === 'ns' ? '[stroke-opacity:0] hover:[stroke-opacity:.2]' : '[stroke-opacity:.24] hover:[stroke-opacity:.42]'}`}
        onClick={open}
      />,
    )
    if (!applies) run = run ? run.concat(pts.slice(1)) : pts.slice()
    if (run && (applies || i === segs.length - 1)) {
      fade.push(
        <polyline
          key={`f${i}`}
          points={PT(run)}
          fill="none"
          stroke="#F6F5EF"
          strokeOpacity={0.72}
          strokeWidth={44}
          strokeLinejoin="miter"
        />,
      )
      run = null
    }
    tags.push(
      <g
        key={sc.code}
        tabIndex={0}
        role="button"
        opacity={applies ? 1 : 0.35}
        className="cursor-pointer outline-none"
        aria-label={`Secțiunea ${sc.sort_order}, ${sc.from_pt} → ${sc.to_pt}${len > 0 ? `, ${n1(len)} m` : ''}`}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            open()
          }
        }}
      >
        <rect x={f1(bx - 20)} y={f1(by - 20)} width={104} height={48} fill="transparent" />
        <circle cx={f1(bx)} cy={f1(by)} r={16} fill={CORE[st]} stroke={INK} strokeWidth={2} />
        <text x={f1(bx)} y={f1(by + 5)} textAnchor="middle" fontSize={15} fontWeight={700} fill="#fff">
          {sc.sort_order}
        </text>
        <text x={f1(bx + 24)} y={f1(by)} fontSize={15} fontWeight={600} fill={len > 0 ? '#131A2B' : '#9AA0A8'}>
          {len > 0 ? `${n1(len)} m` : '? m'}
        </text>
        {cfg.stages.map((S, j) => {
          const cx = f1(bx + 28 + j * 11)
          const cy = f1(by + 13)
          if (!works.includes(S.id)) return <circle key={S.id} cx={cx} cy={cy} r={1.4} fill="#C6C8C2" />
          const r = rowOf(sc.code, S.id)
          const dn = !!r && isDoneRow(v, r)
          return (
            <circle
              key={S.id}
              cx={cx}
              cy={cy}
              r={4}
              fill={dn ? '#4C8FD6' : '#fff'}
              stroke={dn ? '#4C8FD6' : '#9C9E92'}
              strokeWidth={S.id === view ? 2.4 : 1.2}
            >
              <title>{`${S.label}: ${dn ? 'gata' : 'nu e gata'}`}</title>
            </circle>
          )
        })}
        {withNotes.has(sc.code) && (
          <text x={f1(bx + 28 + cfg.stages.length * 11)} y={f1(by + 17)} fontSize={12} fill="#6B6E63">
            ✎
          </text>
        )}
      </g>,
    )
  })
  const retAll: P[] = ret.concat([[ret[ret.length - 1][0], E[1] - MY]])
  const te = tur[tur.length - 1]
  const re = ret[ret.length - 1]

  return (
    <div className="overflow-x-auto rounded-card bg-[#F6F5EF]">
      <svg
        viewBox={vb.join(' ')}
        width="100%"
        role="img"
        aria-label="Traseu PT până la Magistrală, pe secțiuni"
        className="block min-w-[640px]"
        style={{ fontFamily: 'inherit' }}
      >
        <defs>
          <pattern id="ptv-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#E5E4DA" strokeWidth={1} />
          </pattern>
        </defs>
        <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill="url(#ptv-grid)" />
        <Pipe
          p={[
            [E[0] - 300, E[1] - MY],
            [E[0] + 320, E[1] - MY],
          ]}
          core={RET}
          w={1.25}
        />
        <Pipe
          p={[
            [E[0] - 300, E[1]],
            [E[0] + 320, E[1]],
          ]}
          core={TUR}
          w={1.25}
        />
        <text x={f1(E[0] + 10)} y={f1(E[1] - MY - 30)} textAnchor="middle" fontSize={17} fontWeight={700} letterSpacing={2} fill="#131A2B">
          MAGISTRALĂ
        </text>
        <line
          x1={f1(wall[0])}
          y1={f1(wall[1] - 92)}
          x2={f1(wall[0])}
          y2={f1(wall[1] + 214)}
          stroke="#6A7180"
          strokeWidth={2.5}
          strokeDasharray="10 7"
        />
        <text x={f1(wall[0] + 12)} y={f1(wall[1] + 208)} fontSize={15} fontWeight={600} fill="#3A4150">
          Perete bloc
        </text>
        <polyline
          points={PT(pv)}
          fill="none"
          stroke="#8B5CF6"
          strokeWidth={4.5}
          strokeDasharray="1 9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={f1(pv[0][0])} cy={f1(pv[0][1])} r={4.5} fill="#8B5CF6" />
        <circle cx={f1(pv[5][0])} cy={f1(pv[5][1])} r={4.5} fill="#8B5CF6" />
        {under}
        <g pointerEvents="none">
          <Pipe p={retAll} core={RET} />
          <Pipe p={tur} core={TUR} />
          {fade}
        </g>
        {tags}
        {[L[1][0], wall].map((p, i) => (
          <circle key={i} cx={f1(p[0])} cy={f1(p[1])} r={6.5} fill="#fff" stroke={INK} strokeWidth={3} pointerEvents="none" />
        ))}
        {boxes.map(([p, name, side]) => (
          <g key={name} pointerEvents="none">
            <rect x={f1(p[0] - 23)} y={f1(p[1] - 23)} width={46} height={46} rx={5} fill="#D9DCD8" stroke={INK} strokeWidth={3} />
            <path
              d={`M${f1(p[0] - 10)} ${f1(p[1] - 10)}L${f1(p[0] + 10)} ${f1(p[1] + 10)}M${f1(p[0] + 10)} ${f1(p[1] - 10)}L${f1(p[0] - 10)} ${f1(p[1] + 10)}`}
              stroke={INK}
              strokeWidth={2}
              opacity={0.35}
            />
            <text
              x={f1(p[0] + (side > 0 ? 34 : -52))}
              y={f1(p[1] + 5)}
              textAnchor={side > 0 ? 'start' : 'end'}
              fontSize={15}
              fontWeight={700}
              fill="#131A2B"
            >
              {name}
            </text>
          </g>
        ))}
        <rect x={-90} y={-44} width={90} height={88} rx={6} fill="#D9DCD8" stroke={INK} strokeWidth={3} />
        <text x={-45} y={8} textAnchor="middle" fontSize={24} fontWeight={700} fill="#131A2B">
          PT
        </text>
        <circle cx={f1(te[0])} cy={f1(E[1])} r={5} fill="#fff" stroke={INK} strokeWidth={2.5} />
        <circle cx={f1(re[0])} cy={f1(E[1] - MY)} r={5} fill="#fff" stroke={INK} strokeWidth={2.5} />
      </svg>
    </div>
  )
}

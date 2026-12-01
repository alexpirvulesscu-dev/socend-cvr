// Trackerul pe hartă (primul: Termoficare PT2-PT3).
//  · harta: schița lucrării, cu zonele colorate după stare; se trage și se mărește
//  · apeși pe o zonă: lista ei de lucrări (neînceput, în lucru, gata), resurse externe, comentarii
//  · apeși pe un tronson (M1, M2…): provizoratul lui și cota în metri
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  areaItems,
  areaStatus,
  nearZone,
  progress,
  provCode,
  ZONA_LABEL,
  type HartaArea,
  type HartaItem,
  type HartaScene,
  type HartaSeg,
  type Pt,
  type StareZona,
  type Zone,
} from '../../domain/harta'
import type { Stare } from '../../domain/tracker'
import { addItem, deleteItem, errMsg, setKv, statusPatch, updateItem, useHarta, type HartaData } from '../../data/harta'
import { azi } from '../../data/tracker'
import { color } from '../../design/tokens'
import { num, toNum } from '../../lib/format'
import { ErrorStrip, GhostButton, PrimaryButton, Skeleton } from '../../components/ui'
import { toast } from '../../components/Toast'
import { Comentarii } from './Comentarii'

// Culorile de stare, aceleași ca la trackerul pe traseu: gri, galben, albastru.
const ST_FILL: Record<StareZona, string> = { ns: color.line3, ip: color.warnFill, done: color.infoFill, none: color.line3 }
const ST_LINE: Record<StareZona, string> = { ns: color.ink4, ip: color.warnFill, done: color.infoFill, none: color.line3 }
const ST_TX: Record<StareZona, string> = { ns: color.ink3, ip: color.warnPill, done: color.info, none: color.ink4 }
const PILL: Record<StareZona, string> = {
  ns: 'bg-track text-ink-3',
  ip: 'bg-warn-bg text-warn-pill',
  done: 'bg-info-bg text-info',
  none: 'bg-paper-1 text-ink-3',
}
const MONO = 'ui-monospace,Menlo,Consolas,monospace'
const INK = '#2E343B'

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const ptsStr = (a: Pt[]) => a.map((p) => `${p[0]},${p[1]}`).join(' ')
const fmtM = (v: number) => num(v, Number.isInteger(v) ? 0 : 2)

interface Box {
  x: number
  y: number
  w: number
  h: number
}

function ZoneShape({ zone: z, ...attrs }: { zone: Zone } & Omit<React.SVGAttributes<SVGElement>, 'z'>) {
  if (z.t === 's') return <polygon points={ptsStr(z.pts)} {...attrs} />
  if (z.t === 'c') return <circle cx={z.cx} cy={z.cy} r={z.r} {...attrs} />
  return <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={6} {...attrs} />
}

// ── Desenul hărții ───────────────────────────────────────────────────────

interface ContentProps {
  scene: HartaScene
  items: HartaItem[]
  meas: Map<string, number>
  noted: Set<string>
  selArea: string | null
  selSeg: string | null
  showCote: boolean
  provOnly: boolean
}

/** Liniile de cotă: paralele cu fiecare tronson, cu eticheta M1, M2… și metrii, dacă sunt scriși. */
function Dims({ scene, meas, selSeg }: Pick<ContentProps, 'scene' | 'meas' | 'selSeg'>) {
  return (
    <>
      {scene.segs.map((g) => {
        const dx = g.b[0] - g.a[0]
        const dy = g.b[1] - g.a[1]
        const L = Math.hypot(dx, dy)
        if (L < 2) return null
        const u: Pt = [dx / L, dy / L]
        const o: Pt = [-dy / L, dx / L]
        const d = g.dimOff
        const A: Pt = [g.a[0] + o[0] * d, g.a[1] + o[1] * d]
        const B: Pt = [g.b[0] + o[0] * d, g.b[1] + o[1] * d]
        const M = lerp(A, B, 0.5)
        const v = meas.get(g.id)
        const set = v != null
        const txt = set ? `${g.id} · ${fmtM(v)} m` : g.id
        const fs = 12
        const w = txt.length * fs * 0.62 + 16
        const h = fs + 10
        let lx = M[0]
        let ly = M[1]
        const short = L < w + 24
        if (short) {
          lx = M[0] + o[0] * (w / 2 + 12)
          ly = M[1] + o[1] * (h / 2 + 12)
        }
        const sel = selSeg === g.id
        const col = sel ? color.info : color.ink2
        const sw = sel ? 2.4 : 1.4
        const tick = (p: Pt) => (
          <line x1={p[0] - (u[0] + o[0]) * 6} y1={p[1] - (u[1] + o[1]) * 6} x2={p[0] + (u[0] + o[0]) * 6} y2={p[1] + (u[1] + o[1]) * 6} stroke={col} strokeWidth={sw + 0.8} />
        )
        const ext = (p: Pt) => (
          <line x1={p[0] + o[0] * 13} y1={p[1] + o[1] * 13} x2={p[0] + o[0] * (d + 8)} y2={p[1] + o[1] * (d + 8)} stroke={col} strokeWidth={1} />
        )
        return (
          <g key={g.id} data-seg={g.id} className="cursor-pointer">
            <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke="transparent" strokeWidth={22} />
            {ext(g.a)}
            {ext(g.b)}
            <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke={col} strokeWidth={sw} />
            {tick(A)}
            {tick(B)}
            {short && <line x1={M[0]} y1={M[1]} x2={lx} y2={ly} stroke={color.ink2} strokeWidth={1} />}
            <rect x={lx - w / 2} y={ly - h / 2} width={w} height={h} rx={h / 2} fill={set ? color.ink1 : color.paper0} stroke={col} strokeWidth={sel ? 2 : 1} />
            <text x={lx} y={ly + fs * 0.36} textAnchor="middle" fontFamily={MONO} fontSize={fs} fontWeight={600} fill={set ? color.paper0 : color.ink1}>
              {txt}
            </text>
          </g>
        )
      })}
    </>
  )
}

/** Provizoratul: linie punctată de-a lungul traseului, cu un punct de stare pe fiecare tronson. */
function Prov({ scene, items, selSeg, big }: Pick<ContentProps, 'scene' | 'items' | 'selSeg'> & { big: boolean }) {
  const byCode = new Map(items.map((i) => [i.code, i]))
  return (
    <>
      {scene.provChains.map((ch, i) => (
        <polyline
          key={i}
          points={ptsStr(ch)}
          fill="none"
          stroke={scene.provColor}
          strokeWidth={big ? 5 : 3}
          strokeDasharray={big ? '3 8' : '2 6'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {scene.segs.map((g) => {
        const dx = g.b[0] - g.a[0]
        const dy = g.b[1] - g.a[1]
        const L = Math.hypot(dx, dy)
        if (L < 2) return null
        const o: Pt = [-dy / L, dx / L]
        const mid = lerp(g.a, g.b, 0.5)
        const m: Pt = [mid[0] + o[0] * scene.provOff, mid[1] + o[1] * scene.provOff]
        const it = byCode.get(provCode(g.id))
        const st: StareZona = it ? it.status : 'none'
        const c = ST_FILL[st]
        const sel = selSeg === g.id
        const t = `${scene.provLabel} ${g.id} · ${it ? ZONA_LABEL[st] : '–'}`
        const w = t.length * 8.2 + 22
        const lx = m[0] + o[0] * (w / 2 + 20)
        const ly = m[1] + o[1] * (14 + 18)
        return (
          <g key={g.id} data-seg={g.id} className="cursor-pointer">
            <circle cx={m[0]} cy={m[1]} r={big ? 16 : 9} fill="transparent" />
            <circle cx={m[0]} cy={m[1]} r={big ? 8 : 6} fill={c} stroke={sel ? color.ink1 : color.paper0} strokeWidth={sel ? 3 : 2} />
            {big && (
              <>
                <line x1={m[0]} y1={m[1]} x2={lx} y2={ly} stroke={ST_LINE[st]} strokeWidth={1.5} />
                <rect x={lx - w / 2} y={ly - 14} width={w} height={28} rx={14} fill={c} stroke={sel ? color.ink1 : 'none'} strokeWidth={2} />
                <text x={lx} y={ly + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill={st === 'done' ? color.paper0 : color.ink1}>
                  {t}
                </text>
              </>
            )}
          </g>
        )
      })}
    </>
  )
}

/** Etichetele zonelor: nume, procent și câte un punct pentru fiecare lucrare. */
function Tags({ scene, items, noted, selArea }: Pick<ContentProps, 'scene' | 'items' | 'noted' | 'selArea'>) {
  const tw = 200
  const th = 58
  return (
    <>
      {scene.areas.map((a) => {
        const list = areaItems(items, a.id)
        const st = areaStatus(list)
        const tx = a.tag[0] - tw / 2
        const ty = a.tag[1] - th / 2
        const d = list.filter((i) => i.status === 'done').length
        const pct = list.length ? Math.round((d / list.length) * 100) : 0
        const step = Math.min(16, (tw - 70) / Math.max(1, list.length))
        const near = a.zone ? nearZone(a.zone, a.tag[0], a.tag[1]) : null
        return (
          <g key={a.id} data-area={a.id} className="cursor-pointer">
            {near && (
              <>
                <line x1={Math.max(tx, Math.min(near[0], tx + tw))} y1={Math.max(ty, Math.min(near[1], ty + th))} x2={near[0]} y2={near[1]} stroke={INK} strokeWidth={1.5} />
                <circle cx={near[0]} cy={near[1]} r={4} fill={INK} />
              </>
            )}
            <rect x={tx} y={ty} width={tw} height={th} rx={10} fill={color.paper0} stroke={ST_LINE[st]} strokeWidth={a.id === selArea ? 4 : 2.5} />
            <rect x={tx} y={ty} width={8} height={th} rx={3} fill={ST_FILL[st]} />
            <text x={tx + 18} y={ty + 23} fontSize={16} fontWeight={700} fill={color.ink1}>
              {a.name.length > 19 ? a.name.slice(0, 18) + '…' : a.name}
            </text>
            <text x={tx + tw - 10} y={ty + 23} textAnchor="end" fontSize={13} fontWeight={700} fill={ST_TX[st]}>
              {pct}%
            </text>
            {list.map((it, k) => {
              const cx = tx + 24 + k * step
              const cy = ty + 42
              return it.status === 'ns' ? (
                <circle key={it.id} cx={cx} cy={cy} r={5.4} fill={color.track} stroke={color.line3} strokeWidth={1.4} />
              ) : (
                <circle key={it.id} cx={cx} cy={cy} r={6} fill={ST_FILL[it.status]} />
              )
            })}
            {!list.length && (
              <text x={tx + 18} y={ty + 46} fontSize={12} fill={color.ink3}>
                fără lucrări
              </text>
            )}
            {noted.has(a.id) && (
              <>
                <rect x={tx + tw - 50} y={ty + 34} width={40} height={16} rx={8} fill={color.accentSoft} />
                <text x={tx + tw - 30} y={ty + 46} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={color.accent}>
                  notă
                </text>
              </>
            )}
          </g>
        )
      })}
    </>
  )
}

const MapContent = memo(function MapContent({ scene, items, meas, noted, selArea, selSeg, showCote, provOnly }: ContentProps) {
  // Părțile fixe ale desenului (fundal, conducte, cămine, etichete) vin gata făcute din configurația trackerului.
  const raw = (html: string, extra?: React.SVGAttributes<SVGGElement>) => <g {...extra} dangerouslySetInnerHTML={{ __html: html }} />
  if (provOnly) {
    return (
      <>
        {raw(scene.svgUnder)}
        {raw(scene.svgPipes, { opacity: 0.18 })}
        {raw(scene.svgBoxes, { opacity: 0.5 })}
        <Prov scene={scene} items={items} selSeg={selSeg} big />
      </>
    )
  }
  return (
    <>
      {raw(scene.svgUnder)}
      {scene.areas.map((a) => {
        if (!a.zone) return null
        const st = areaStatus(areaItems(items, a.id))
        return (
          <g key={a.id} data-area={a.id} className="cursor-pointer">
            <ZoneShape zone={a.zone} fill={ST_FILL[st]} fillOpacity={st === 'ns' ? 0.32 : 0.18} />
            <ZoneShape zone={a.zone} fill="url(#hm-soil)" />
            <ZoneShape zone={a.zone} fill="none" stroke={ST_LINE[st]} strokeWidth={a.id === selArea ? 5 : 2.5} strokeDasharray="9 6" />
          </g>
        )
      })}
      {raw(scene.svgPipes)}
      {raw(scene.svgBoxes)}
      {raw(scene.svgLabels)}
      <Prov scene={scene} items={items} selSeg={selSeg} big={false} />
      {showCote && <Dims scene={scene} meas={meas} selSeg={selSeg} />}
      <Tags scene={scene} items={items} noted={noted} selArea={selArea} />
    </>
  )
})

// ── Harta: tras, mărit, apăsat ───────────────────────────────────────────

function Harta({
  scene,
  content,
  onArea,
  onSeg,
  tools,
}: {
  scene: HartaScene
  content: ReactNode
  onArea: (id: string) => void
  onSeg: (id: string) => void
  tools: (api: { zoom: (f: number) => void; frame: (b: Box) => void }) => ReactNode
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [vb, setVb] = useState<Box>({ x: 0, y: 0, w: scene.w, h: scene.h })
  const vbRef = useRef(vb)
  vbRef.current = vb
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<{ sx: number; sy: number; vb: Box; moved: boolean; area?: string; seg?: string } | null>(null)
  const [dragging, setDragging] = useState(false)

  /** Din pixeli de ecran în coordonatele desenului. */
  function toSvg(cx: number, cy: number) {
    const r = svg.current!.getBoundingClientRect()
    const v = vbRef.current
    const k = Math.max(v.w / r.width, v.h / r.height)
    const ox = (r.width * k - v.w) / 2
    const oy = (r.height * k - v.h) / 2
    return { x: v.x - ox + (cx - r.left) * k, y: v.y - oy + (cy - r.top) * k, k }
  }
  function zoomAt(cx: number, cy: number, f: number) {
    const p = toSvg(cx, cy)
    const v = vbRef.current
    const nw = Math.min(scene.w * 1.6, Math.max(260, v.w * f))
    const g = nw / v.w
    setVb({ x: p.x - (p.x - v.x) * g, y: p.y - (p.y - v.y) * g, w: v.w * g, h: v.h * g })
  }
  const center = (): [number, number] => {
    const r = svg.current!.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  }

  // rotița: ascultător ne-pasiv, ca pagina să nu deruleze în timp ce mărești harta
  const zoomRef = useRef(zoomAt)
  zoomRef.current = zoomAt
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
      zoomRef.current(e.clientX, e.clientY, Math.exp(Math.max(-60, Math.min(60, d)) * 0.0012))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function down(e: React.PointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (ptrs.current.size === 1) {
      const t = (e.target as Element).closest<SVGElement>('[data-area],[data-seg]')
      drag.current = { sx: e.clientX, sy: e.clientY, vb: { ...vbRef.current }, moved: false, area: t?.dataset.area, seg: t?.dataset.seg }
    } else if (drag.current) drag.current.moved = true
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const prev = ptrs.current.get(e.pointerId)
    if (!prev) return
    if (ptrs.current.size === 2) {
      // două degete: mărire
      const other = [...ptrs.current.entries()].find(([id]) => id !== e.pointerId)![1]
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y)
      const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (d1 > 0) zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, Math.pow(d0 / d1, 0.5))
      return
    }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const dr = drag.current
    if (!dr) return
    const dx = e.clientX - dr.sx
    const dy = e.clientY - dr.sy
    if (!dr.moved && Math.hypot(dx, dy) > 6) {
      dr.moved = true
      setDragging(true)
    }
    if (dr.moved) {
      const k = toSvg(0, 0).k
      setVb((v) => ({ ...v, x: dr.vb.x - dx * k, y: dr.vb.y - dy * k }))
    }
  }
  function up(e: React.PointerEvent<SVGSVGElement>) {
    if (!ptrs.current.has(e.pointerId)) return
    ptrs.current.delete(e.pointerId)
    const dr = drag.current
    if (ptrs.current.size === 0 && dr) {
      setDragging(false)
      if (!dr.moved && e.type === 'pointerup') {
        if (dr.area) onArea(dr.area)
        else if (dr.seg) onSeg(dr.seg)
      }
      drag.current = null
    }
  }

  return (
    <>
      <svg
        ref={svg}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Harta lucrării"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={`block h-full w-full touch-none select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {content}
      </svg>
      {tools({ zoom: (f) => zoomAt(...center(), f), frame: setVb })}
    </>
  )
}

// ── Panoul lateral ───────────────────────────────────────────────────────

function Drawer({ eyebrow, title, onClose, head, children }: { eyebrow: string; title: string; onClose: () => void; head?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line-2 bg-paper-0 shadow-e2" aria-label={title}>
      <div className="space-y-2 border-b border-line-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-meta font-semibold uppercase tracking-[0.07em] text-ink-3">{eyebrow}</p>
            <h3 className="text-card font-semibold text-ink-1">{title}</h3>
          </div>
          <button onClick={onClose} aria-label="Închide" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-segment text-ink-3 hover:text-ink-1">
            ✕
          </button>
        </div>
        {head}
      </div>
      <div className="flex-1 overflow-y-auto p-5">{children}</div>
    </aside>
  )
}

const sec = 'mb-2 mt-5 text-meta font-semibold uppercase tracking-[0.07em] text-ink-3 first:mt-0'
const inputCls = 'h-10 w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'

/** Cele trei stări ale unei lucrări, ca butoane mici: Nu · În lucru · Gata. */
function Stari({ value, onChange, label }: { value: Stare; onChange: (s: Stare) => void; label: string }) {
  const opts: [Stare, string, string][] = [
    ['ns', 'Nu', 'bg-paper-0 text-ink-1 shadow-seg'],
    ['ip', 'În lucru', 'bg-warn-fill text-ink-1'],
    ['done', 'Gata', 'bg-info-fill text-paper-0'],
  ]
  return (
    <div className="inline-flex shrink-0 gap-0.5 rounded-[9px] bg-segment p-0.5" role="group" aria-label={label}>
      {opts.map(([s, l, on]) => (
        <button
          key={s}
          onClick={() => value !== s && onChange(s)}
          aria-pressed={value === s}
          className={`rounded-[7px] px-2 py-1.5 text-sub font-semibold transition-colors duration-[120ms] ease-std ${value === s ? on : 'text-ink-3 hover:text-ink-1'}`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

type Mutate = (next: HartaData, save: () => Promise<unknown>) => void

function AreaPanel({ data, area, mutate, setData, onClose }: { data: HartaData; area: HartaArea; mutate: Mutate; setData: (d: HartaData) => void; onClose: () => void }) {
  const scene = data.tracker.config.scene
  const list = areaItems(data.items, area.id)
  const st = areaStatus(list)
  const p = progress(list)
  const [edit, setEdit] = useState<{ id: string; label: string } | null>(null)
  const [nou, setNou] = useState('')
  const extSaved = data.kv.find((k) => k.kind === 'ext' && k.key === area.id)?.txt ?? ''
  const [ext, setExt] = useState(extSaved)

  const patchItem = (it: HartaItem, patch: Partial<HartaItem>) =>
    mutate({ ...data, items: data.items.map((x) => (x.id === it.id ? { ...x, ...patch } : x)) }, () => updateItem(it.id, patch))

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const order = list.slice()
    ;[order[i], order[j]] = [order[j], order[i]]
    const changed = order.map((x, k) => ({ x, ord: k + 1 })).filter(({ x, ord }) => x.sort_order !== ord)
    const map = new Map(changed.map(({ x, ord }) => [x.id, ord]))
    mutate(
      { ...data, items: data.items.map((x) => (map.has(x.id) ? { ...x, sort_order: map.get(x.id)! } : x)) },
      () => Promise.all(changed.map(({ x, ord }) => updateItem(x.id, { sort_order: ord })))
    )
  }

  function remove(it: HartaItem) {
    if (!window.confirm(`Ștergi lucrarea „${it.label}”?`)) return
    mutate({ ...data, items: data.items.filter((x) => x.id !== it.id) }, () => deleteItem(it.id))
  }

  async function add() {
    const label = nou.trim().slice(0, 80)
    if (!label) return
    try {
      const it = await addItem(data.tracker.id, { area: area.id, label, sort_order: (list[list.length - 1]?.sort_order ?? 0) + 1 })
      setData({ ...data, items: [...data.items, it] })
      setNou('')
    } catch (e) {
      toast(`Nu s-a salvat: ${errMsg(e)}`)
    }
  }

  function saveExt() {
    const v = ext.trim().slice(0, 200)
    if (v === extSaved) return
    const rest = data.kv.filter((k) => !(k.kind === 'ext' && k.key === area.id))
    mutate({ ...data, kv: v ? [...rest, { kind: 'ext', key: area.id, num: null, txt: v }] : rest }, () => setKv(data.tracker.id, 'ext', area.id, { txt: v || null }))
  }

  const ib = 'flex h-7 w-7 items-center justify-center rounded-[8px] border border-line-2 bg-paper-0 text-sub text-ink-2 hover:border-line-3 disabled:opacity-30'
  return (
    <Drawer
      eyebrow={scene.sheets[String(area.sheet)] ?? ''}
      title={area.name}
      onClose={onClose}
      head={
        <>
          <div className="flex items-center gap-2.5">
            <span className={`rounded-full px-2.5 py-0.5 text-sub font-semibold ${PILL[st]}`}>{ZONA_LABEL[st]}</span>
            <span className="text-sub tabular-nums text-ink-3">
              {p.done} din {p.total} · {p.pct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-track">
            <div className="h-full rounded-full" style={{ width: `${p.pct}%`, background: ST_FILL[st] }} />
          </div>
        </>
      }
    >
      <p className={sec}>Lucrări</p>
      {list.length === 0 && <p className="text-sub text-ink-3">Nicio lucrare în zona asta. Adaugă prima mai jos.</p>}
      <ul className="divide-y divide-line-1">
        {list.map((it, i) =>
          edit?.id === it.id ? (
            <li key={it.id} className="py-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const label = edit.label.trim().slice(0, 80)
                  if (label && label !== it.label) patchItem(it, { label })
                  setEdit(null)
                }}
                className="flex gap-2"
              >
                <input value={edit.label} maxLength={80} autoFocus onChange={(e) => setEdit({ ...edit, label: e.target.value })} aria-label="Denumire lucrare" className={inputCls} />
                <PrimaryButton type="submit">Salvează</PrimaryButton>
              </form>
            </li>
          ) : (
            <li key={it.id} className="py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className={`min-w-0 text-row font-semibold ${it.status === 'done' ? 'text-ink-3 line-through' : 'text-ink-1'}`}>
                  {it.label}
                  {it.extra && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-meta font-bold text-accent-ink no-underline">suplimentar</span>}
                </span>
                <Stari value={it.status} label={it.label} onChange={(s) => patchItem(it, statusPatch(s, azi()))} />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-sub text-ink-3">
                  <input type="checkbox" checked={it.extra} onChange={(e) => patchItem(it, { extra: e.target.checked })} className="h-3.5 w-3.5 accent-accent" />
                  Lucrare suplimentară (se plătește separat)
                </label>
                <span className="flex gap-1">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Mută mai sus" className={ib}>
                    ↑
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Mută mai jos" className={ib}>
                    ↓
                  </button>
                  <button onClick={() => setEdit({ id: it.id, label: it.label })} aria-label="Modifică denumirea" className={ib}>
                    ✎
                  </button>
                  <button onClick={() => remove(it)} aria-label="Șterge lucrarea" className={`${ib} hover:text-neg`}>
                    ✕
                  </button>
                </span>
              </div>
            </li>
          )
        )}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
        className="mt-3 flex gap-2"
      >
        <input value={nou} maxLength={80} onChange={(e) => setNou(e.target.value)} placeholder="Lucrare nouă (ex. Umplutură nisip)" aria-label="Lucrare nouă" className={inputCls} />
        <GhostButton onClick={() => void add()}>Adaugă</GhostButton>
      </form>

      <p className={sec}>Resurse externe</p>
      <input
        value={ext}
        maxLength={200}
        onChange={(e) => setExt(e.target.value)}
        onBlur={saveExt}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        placeholder="Ex. sudori, macara, vidanjă. Gol dacă nu e nevoie."
        aria-label="Resurse externe"
        className={inputCls}
      />

      <Comentarii trackerId={data.tracker.id} code={area.id} notes={data.notes} onChange={(notes) => setData({ ...data, notes })} />
    </Drawer>
  )
}

function SegPanel({ data, seg, mutate, onClose, onNext }: { data: HartaData; seg: HartaSeg; mutate: Mutate; onClose: () => void; onNext: () => void }) {
  const scene = data.tracker.config.scene
  const it = data.items.find((i) => i.code === provCode(seg.id))
  const meas = data.kv.filter((k) => k.kind === 'meas' && k.num != null)
  const saved = meas.find((k) => k.key === seg.id)?.num ?? null
  const [val, setVal] = useState(saved == null ? '' : fmtM(saved))
  const total = meas.reduce((s, k) => s + (k.num ?? 0), 0)

  function save(raw: string, next: boolean) {
    const n = raw.trim() === '' ? null : toNum(raw)
    if (n != null && !(n >= 0)) return toast('Scrie lungimea în metri.')
    if (n !== saved) {
      const rest = data.kv.filter((k) => !(k.kind === 'meas' && k.key === seg.id))
      mutate({ ...data, kv: n == null ? rest : [...rest, { kind: 'meas', key: seg.id, num: n, txt: null }] }, () => setKv(data.tracker.id, 'meas', seg.id, { num: n }))
    }
    if (next) onNext()
  }

  const big: [Stare, string, string][] = [
    ['ns', 'Neînceput', 'border-line-3 bg-line-3 text-ink-1'],
    ['ip', 'În lucru', 'border-warn-fill bg-warn-fill text-ink-1'],
    ['done', 'Finalizat', 'border-info-fill bg-info-fill text-paper-0'],
  ]
  return (
    <Drawer
      eyebrow={`${scene.sheets[String(seg.sheet)] ?? ''} · tronson ${seg.id}`}
      title={`${scene.provLabel} ${seg.id}`}
      onClose={onClose}
      head={
        <p className="text-sub text-ink-3">
          {seg.desc}
          {seg.note ? ` · ${seg.note}` : ''}
        </p>
      }
    >
      <p className={sec}>{scene.provTitle}</p>
      {it ? (
        <div className="grid grid-cols-3 gap-1.5">
          {big.map(([s, l, on]) => (
            <button
              key={s}
              aria-pressed={it.status === s}
              onClick={() =>
                it.status !== s &&
                mutate({ ...data, items: data.items.map((x) => (x.id === it.id ? { ...x, ...statusPatch(s, azi()) } : x)) }, () => updateItem(it.id, statusPatch(s, azi())))
              }
              className={`rounded-btn border px-1.5 py-2.5 text-row font-semibold leading-tight ${it.status === s ? on : 'border-line-2 bg-paper-0 text-ink-2 hover:border-line-3'}`}
            >
              {l}
              {s === 'done' && <span className="block text-meta font-medium">{scene.provDone}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sub text-ink-3">Lucrarea de provizorat pentru acest tronson lipsește.</p>
      )}

      <p className={sec}>Cotă tronson</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(val, true)
        }}
      >
        <label htmlFor="seg-cota" className="mb-1 block text-sub font-medium text-ink-3">
          Lungime (m)
        </label>
        <input id="seg-cota" value={val} inputMode="decimal" autoFocus onChange={(e) => setVal(e.target.value)} placeholder="ex. 12,5" className={`${inputCls} text-card tabular-nums`} />
        <div className="mt-3 flex flex-wrap gap-2">
          <PrimaryButton type="submit">Salvează și treci la următoarea</PrimaryButton>
          <GhostButton
            onClick={() => {
              setVal('')
              save('', false)
            }}
          >
            Șterge
          </GhostButton>
        </div>
      </form>
      <p className="mt-4 text-sub text-ink-3">
        Total măsurat: <b className="tabular-nums text-ink-1">{fmtM(total)} m</b> din {scene.segs.length} tronsoane ({meas.length} completate).
      </p>
    </Drawer>
  )
}

// ── Fila ─────────────────────────────────────────────────────────────────

export function TrackerHarta({ trackerId }: { trackerId: string }) {
  const { data, error, reload, setData } = useHarta(trackerId)
  const [selArea, setSelArea] = useState<string | null>(null)
  const [selSeg, setSelSeg] = useState<string | null>(null)
  const [showCote, setShowCote] = useState(true)
  const [provOnly, setProvOnly] = useState(false)

  const meas = useMemo(() => new Map((data?.kv ?? []).filter((k) => k.kind === 'meas' && k.num != null).map((k) => [k.key, k.num!])), [data?.kv])
  const noted = useMemo(() => new Set((data?.notes ?? []).map((n) => n.segment_code)), [data?.notes])

  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-[60vh] w-full" />

  const scene = data.tracker.config.scene
  const p = progress(data.items)
  const zone = scene.areas.map((a) => areaStatus(areaItems(data.items, a.id)))
  const n = (s: StareZona) => zone.filter((x) => x === s).length

  /** Schimbă întâi ecranul, apoi salvează; dacă salvarea cade, reîncarcă datele adevărate. */
  const mutate: Mutate = (next, save) => {
    setData(next)
    save().catch((e) => {
      toast(`Nu s-a salvat: ${errMsg(e)}`)
      void reload()
    })
  }
  const close = () => {
    setSelArea(null)
    setSelSeg(null)
  }
  const area = selArea ? scene.areas.find((a) => a.id === selArea) : undefined
  const segIx = selSeg ? scene.segs.findIndex((s) => s.id === selSeg) : -1
  const seg = segIx >= 0 ? scene.segs[segIx] : undefined

  const tbtn = 'rounded-[10px] border border-line-2 bg-paper-0 px-2.5 py-1.5 text-sub font-semibold text-ink-1 shadow-seg hover:border-line-3'
  const tOn = '!border-accent !bg-accent !text-paper-0'
  const sw = (bg: string) => <span className="inline-block h-3 w-3 shrink-0 rounded-[3px]" style={{ background: bg }} />

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          {data.tracker.subtitle && <p className="text-sub font-semibold text-ink-3">{data.tracker.subtitle}</p>}
          <h2 className="text-card font-semibold text-ink-1">{data.tracker.name}</h2>
        </div>
        <div className="flex items-center gap-3.5 rounded-card border border-line-2 bg-paper-0 px-4 py-2.5">
          <span className="text-stat-sm font-bold tabular-nums leading-none text-ink-1">{p.pct}%</span>
          <span className="grid min-w-[200px] gap-1.5">
            <span className="block h-1 rounded-full bg-track">
              <span className="block h-full rounded-full bg-info-fill" style={{ width: `${p.pct}%` }} />
            </span>
            <span className="text-sub text-ink-3">
              {p.done} din {p.total} lucrări · zone: {n('done')} gata, {n('ip')} în lucru, {n('ns')} neîncepute
            </span>
          </span>
        </div>
      </div>

      <div className="relative h-[calc(100dvh-230px)] min-h-[460px] overflow-hidden rounded-card border border-line-2 bg-paper-2">
        <Harta
          scene={scene}
          onArea={(id) => {
            if (provOnly) return
            setSelSeg(null)
            setSelArea(id)
          }}
          onSeg={(id) => {
            setSelArea(null)
            setSelSeg(id)
          }}
          content={<MapContent scene={scene} items={data.items} meas={meas} noted={noted} selArea={selArea} selSeg={selSeg} showCote={showCote} provOnly={provOnly} />}
          tools={({ zoom, frame }) => (
            <div className="absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap gap-1.5">
              <button className={tbtn} onClick={() => zoom(1 / 1.2)} aria-label="Mărește">
                +
              </button>
              <button className={tbtn} onClick={() => zoom(1.2)} aria-label="Micșorează">
                −
              </button>
              <button className={tbtn} onClick={() => frame({ x: 0, y: 0, w: scene.w, h: scene.h })}>
                Toată harta
              </button>
              {scene.frames.map((f) => (
                <button key={f.label} className={tbtn} onClick={() => frame(f)}>
                  {f.label}
                </button>
              ))}
              <button
                className={`${tbtn} ${provOnly ? tOn : ''}`}
                aria-pressed={provOnly}
                onClick={() => {
                  setProvOnly(!provOnly)
                  setSelArea(null)
                }}
              >
                Doar provizorat
              </button>
              <button className={`${tbtn} ${showCote ? tOn : ''}`} aria-pressed={showCote} onClick={() => setShowCote(!showCote)}>
                Cote (m)
              </button>
            </div>
          )}
        />
        <p className="pointer-events-none absolute right-3 top-3 hidden rounded-[8px] bg-paper-0/90 px-2.5 py-1.5 text-sub text-ink-2 lg:block">
          Trage pentru a muta · rotița pentru zoom · apasă o zonă sau o cotă
        </p>
        <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-[12px] border border-line-2 bg-paper-0 px-3 py-2 text-sub text-ink-2">
          <span className="inline-flex items-center gap-1.5">{sw(ST_FILL.ns)}Neînceput</span>
          <span className="inline-flex items-center gap-1.5">{sw(ST_FILL.ip)}În lucru</span>
          <span className="inline-flex items-center gap-1.5">{sw(ST_FILL.done)}Finalizat</span>
          {scene.pipeLegend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-[22px] rounded-[3px]" style={{ background: l.color, boxShadow: `0 0 0 2px ${INK}` }} />
              {l.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-[22px]" style={{ borderTop: `3px dotted ${scene.provColor}` }} />
            {scene.provLabel}
          </span>
        </div>
      </div>

      {area && <AreaPanel key={area.id} data={data} area={area} mutate={mutate} setData={setData} onClose={close} />}
      {seg && (
        <SegPanel
          key={seg.id}
          data={data}
          seg={seg}
          mutate={mutate}
          onClose={close}
          onNext={() => (segIx < scene.segs.length - 1 ? setSelSeg(scene.segs[segIx + 1].id) : close())}
        />
      )}
    </div>
  )
}

// Fila „Hartă": traseul pe secțiuni, identic cu harta din trackerul vechi.
// Culoarea = tipul secțiunii; plin = gata, hașurat = în lucru, gol = neînceput.
// Sub fiecare secțiune, un punct pe lucrare (albastru = gata). Click pe secțiune:
// lucrările ei, „Bifează gata" și comentariile. Dedesubt, căminele.
import { useEffect, useRef, useState } from 'react'
import { color } from '../../../design/tokens'
import { Card, GhostButton, Modal, Pill, PrimaryButton, SegmentedControl } from '../../../components/ui'
import { toast } from '../../../components/Toast'
import { addSegNote, deleteSegNote, updateSegNote, type SegNote } from '../../../data/tracker'
import { savePointNote } from '../../../data/trackerV2'
import { STARE_LABEL, type Segment, type Stare } from '../../../domain/tracker'
import {
  isDoneRow,
  lastDay,
  rowSt,
  segName,
  segRoute,
  segTitle,
  stageLabel,
  stagesOf,
  tot,
  wKey,
  listSt,
  type Row,
} from '../../../domain/trackerV2'
import { dataRo, num } from '../../../lib/format'
import { STARE_TONE, m1, nr } from './bits'
import { PtvMap } from './ptvMap'
import type { T2 } from './state'

// Culorile de stare ale căminelor: albastru = gata, galben = în lucru, gri = neînceput.
const STARE_FILL: Record<Stare, string> = { done: color.infoFill, ip: color.warnFill, ns: color.line3 }

/** Rândurile hărții: câți metri încap pe un rând după lățimea ecranului. */
function rowsFor(segments: Segment[], width: number): Segment[][] {
  const target = width >= 1400 ? 300 : width >= 1000 ? 220 : width >= 700 ? 150 : 95
  const groups: Segment[][] = []
  for (const s of segments) {
    const last = groups[groups.length - 1]
    if (last && last[0].from_pt === s.from_pt) last.push(s)
    else groups.push([s])
  }
  const rows: Segment[][] = []
  let cur: Segment[] = []
  let sum = 0
  groups.forEach((g, i) => {
    cur.push(...g)
    sum += g.reduce((s, x) => s + Number(x.length_m), 0)
    if (sum >= target && groups.length - (i + 1) > 1) {
      rows.push(cur)
      cur = []
      sum = 0
    }
  })
  if (cur.length) rows.push(cur)
  return rows
}

function Traseu({
  t,
  view,
  onSegment,
  onPoint,
}: {
  t: T2
  view: string
  onSegment: (s: Segment) => void
  onPoint: (r: Row) => void
}) {
  const { data, values: v, model } = t
  const cfg = data.tracker.config
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(900)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver((e) => setW(Math.max(320, Math.round(e[0].contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const pins = new Map<string, Row>()
  for (const r of model.rows) if (r.point?.at_pt) pins.set(r.point.at_pt, r)
  const withNotes = new Set(data.notes.map((n) => n.segment_code))
  const stDone = (code: string, st: string) => {
    const r = model.byKey.get(wKey(code, st))
    return !!r && isDoneRow(v, r)
  }
  const segSt = (s: Segment): Stare =>
    listSt(stagesOf(cfg, s.kind).map((st) => rowSt(v, model.byKey.get(wKey(s.code, st))!)))
  const rows = rowsFor(data.segments, W)

  return (
    <div ref={box} className="grid">
      {rows.map((segs, ri) => {
        const X0 = 26
        const X1 = W - 26
        const MIN = Math.min(46, (X1 - X0) / segs.length)
        const total = segs.reduce((s, x) => s + Number(x.length_m), 0)
        let w = segs.map((s) => Math.max(MIN, ((X1 - X0) * Number(s.length_m)) / total))
        const k = (X1 - X0) / w.reduce((a, b) => a + b, 0)
        w = w.map((x) => x * k)
        const lastPt = segs[segs.length - 1].to_pt
        const rowPts = [...new Set(segs.map((s) => s.from_pt)), lastPt]
        const hasTop = rowPts.some((p) => pins.has(p))
        const Y = hasTop ? 92 : 50
        const H = Y + 58
        let x = X0
        const pos = segs.map((s, i) => {
          const o = { s, x, w: w[i] }
          x += w[i]
          return o
        })
        const ticks: [string, number][] = pos.filter((o) => o.s.part === 0).map((o) => [o.s.from_pt, o.x])
        ticks.push([lastPt, X1])
        return (
          <div key={ri}>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`Traseu ${rowPts[0]}-${lastPt}`}>
              <defs>
                {cfg.types.map((tp) => (
                  <pattern key={tp.id} id={`hatch-${ri}-${tp.id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="7" height="7" fill={color.paper0} />
                    <rect width="3.5" height="7" fill={tp.color} />
                  </pattern>
                ))}
              </defs>
              {pos.map(({ s, x: sx, w: sw }) => {
                const list = stagesOf(cfg, s.kind)
                const applies = view === 'all' || list.includes(view)
                const st: Stare = view === 'all' ? segSt(s) : applies && stDone(s.code, view) ? 'done' : 'ns'
                const tc = t.typeColor(s.kind)
                const fill = st === 'done' ? tc : st === 'ip' ? `url(#hatch-${ri}-${s.kind})` : color.paper0
                const cx = sx + sw / 2
                const gap = 9
                const dw = list.length * gap
                return (
                  <g
                    key={s.code}
                    className="cursor-pointer outline-none [&:hover>.hit]:fill-paper-1 [&:focus-visible>.hit]:fill-paper-1"
                    tabIndex={0}
                    role="button"
                    opacity={applies ? 1 : 0.28}
                    aria-label={`${segName(s)}, ${m1(Number(s.length_m))}, ${STARE_LABEL[segSt(s)]}`}
                    onClick={() => onSegment(s)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSegment(s)
                      }
                    }}
                  >
                    <rect className="hit" x={sx + 1} y={Y - 30} width={sw - 2} height={70} rx={10} fill="transparent" />
                    <rect x={sx + 3} y={Y - 8} width={sw - 6} height={16} rx={8} fill={fill} stroke={tc} strokeWidth={2} />
                    {st === 'done' && sw > 26 && (
                      <path d={`M${cx - 5} ${Y} l3.5 3.5 l7 -7`} stroke="#fff" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    )}
                    {sw > 34 && (
                      <text x={cx} y={Y - 15} textAnchor="middle" fontSize={12} fontWeight={600} fill={color.ink2} className="tabular-nums">
                        {num(Number(s.length_m), 1)}
                      </text>
                    )}
                    {sw > dw + 8 &&
                      list.map((k2, i) => {
                        const on = stDone(s.code, k2)
                        return (
                          <circle
                            key={k2}
                            cx={cx - dw / 2 + gap / 2 + i * gap}
                            cy={Y + 20}
                            r={3.4}
                            fill={on ? color.infoFill : color.track}
                            stroke={on ? color.infoFill : color.ink4}
                            strokeWidth={k2 === view ? 2 : 1}
                          >
                            <title>{`${stageLabel(cfg, k2)}: ${on ? 'gata' : 'nu e gata'}`}</title>
                          </circle>
                        )
                      })}
                    {withNotes.has(s.code) && sw > dw + 30 && (
                      <text x={cx + dw / 2 + 5} y={Y + 24} fontSize={12} fill={color.ink3}>
                        ✎<title>Are comentarii</title>
                      </text>
                    )}
                  </g>
                )
              })}
              {pos
                .filter((o) => o.s.part > 0)
                .map((o) => (
                  <line key={`sep-${o.s.code}`} x1={o.x} y1={Y - 12} x2={o.x} y2={Y + 12} stroke={color.ink4} strokeDasharray="2 2" />
                ))}
              {ticks.map(([pt, tx]) => {
                const pin = pins.get(pt)
                const pst = pin ? rowSt(v, pin) : 'ns'
                return (
                  <g key={`t-${pt}`}>
                    <line x1={tx} y1={Y - 13} x2={tx} y2={Y + 13} stroke={color.ink1} strokeWidth={2.5} strokeLinecap="round" />
                    <text x={tx} y={Y + 50} textAnchor="middle" fontSize={14} fontWeight={700} fill={color.ink1}>
                      {pt}
                    </text>
                    {pin && (
                      <g
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`${pin.label}, ${STARE_LABEL[pst]}`}
                        onClick={() => onPoint(pin)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onPoint(pin)
                          }
                        }}
                      >
                        {(() => {
                          const c = STARE_FILL[pst]
                          const f = pst === 'ns' ? color.paper0 : c
                          const tcol = pst === 'ns' ? color.ink1 : '#fff'
                          const bw = 84
                          const bx = Math.min(Math.max(tx - bw / 2, 2), W - bw - 2)
                          return (
                            <>
                              <line x1={tx} y1={34} x2={tx} y2={Y - 10} stroke={c} strokeWidth={2} />
                              <rect x={bx} y={8} width={bw} height={26} rx={13} fill={f} stroke={c} strokeWidth={2} />
                              <rect x={bx + 10} y={14} width={13} height={13} rx={3} fill="none" stroke={tcol} strokeWidth={2} />
                              <text x={bx + 30} y={26} fontSize={12} fontWeight={700} fill={tcol}>
                                CVGA
                              </text>
                            </>
                          )
                        })()}
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>
            {ri < rows.length - 1 && <div className="my-0.5 h-px bg-line-1" />}
          </div>
        )
      })}
    </div>
  )
}

// ── Panoul secțiunii ─────────────────────────────────────────────────────

function SegmentPanel({ t, seg, onClose }: { t: T2; seg: Segment; onClose: () => void }) {
  const cfg = t.data.tracker.config
  const type = cfg.types.find((x) => x.id === seg.kind)
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <Modal title={segTitle(cfg, seg)} onClose={onClose}>
      <p className="-mt-2 mb-4 text-row text-ink-3">
        {cfg.numbered
          ? [segRoute(seg), seg.note].filter(Boolean).join(' · ')
          : `${m1(Number(seg.length_m))} · ${type?.label ?? seg.kind}`}
      </p>
      {cfg.numbered && <Lungime t={t} seg={seg} />}
      <ul className="divide-y divide-line-1">
        {stagesOf(cfg, seg.kind).map((k) => {
          const r = t.model.byKey.get(wKey(seg.code, k))!
          const done = isDoneRow(t.values, r)
          const x = tot(t.values, r.key)
          const ld = lastDay(t.values, r.key)
          return (
            <li key={k} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <p className="text-row font-semibold text-ink-1">{stageLabel(cfg, k)}</p>
                {done ? (
                  ld && <p className="text-sub text-ink-4">gata din {dataRo(ld)}</p>
                ) : x > 0 ? (
                  <p className="text-sub tabular-nums text-ink-4">
                    {nr(x)} din {nr(r.cant ?? 0)} {r.um === 'ml' ? 'm' : r.um}
                  </p>
                ) : null}
              </div>
              <button
                onClick={async () => {
                  setBusy(k)
                  await t.toggleDone(r)
                  setBusy(null)
                }}
                disabled={busy === k}
                aria-pressed={done}
                className={`rounded-full px-3.5 py-1.5 text-sub font-semibold transition-colors duration-[120ms] ease-std ${
                  done ? 'bg-info-fill text-paper-0' : 'bg-segment text-ink-2 hover:text-ink-1'
                }`}
              >
                {done ? '✓ Gata' : 'Bifează gata'}
              </button>
            </li>
          )
        })}
      </ul>
      <NoteSectiune t={t} seg={seg} />
    </Modal>
  )
}

/** Lungimea secțiunii, în m; goală până se măsoară. */
function Lungime({ t, seg }: { t: T2; seg: Segment }) {
  const v = Number(seg.length_m)
  const [val, setVal] = useState(v > 0 ? num(v, 1) : '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="mb-3"
      onSubmit={async (e) => {
        e.preventDefault()
        const n = Number(val.replace(/\s/g, '').replace(/\./g, '').replace(',', '.'))
        setBusy(true)
        const bad = await t.setLength(seg, n)
        setBusy(false)
        setErr(bad)
      }}
    >
      <label className="flex items-center gap-2">
        <span className="text-sub font-semibold text-ink-2">Lungime (m)</span>
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          inputMode="decimal"
          placeholder="nemăsurată"
          className="h-9 w-28 rounded-btn border border-line-2 bg-paper-0 px-3 text-row tabular-nums text-ink-1 focus:border-accent"
        />
        <PrimaryButton type="submit" disabled={busy || !val.trim()}>
          Salvează
        </PrimaryButton>
      </label>
      {err && <p className="mt-1.5 text-sub text-neg">{err}</p>}
    </form>
  )
}

/** Data și ora unui comentariu, pe ora României: „24 nov. 2026, 18:42". */
function cand(iso: string): string {
  return new Date(iso).toLocaleString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Comentariile unei secțiuni: scrii, Enter, iar data și ora se pun singure. */
function NoteSectiune({ t, seg }: { t: T2; seg: Segment }) {
  const data = t.data
  const list = data.notes.filter((n) => n.segment_code === seg.code).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const [body, setBody] = useState('')
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(`Nu s-a salvat: ${e instanceof Error ? e.message : ((e as { message?: string })?.message ?? e)}`)
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      if (!body.trim()) return
      const n = await addSegNote(data.tracker.id, { segment_code: seg.code, body: body.trim() })
      t.setData({ ...data, notes: [...data.notes, n] })
      setBody('')
    })

  const saveEdit = () =>
    run(async () => {
      if (!edit) return
      if (!edit.body.trim()) return toast('Comentariul nu poate fi gol. Șterge-l dacă nu mai e bun.')
      const n = await updateSegNote(edit.id, edit.body.trim())
      t.setData({ ...data, notes: data.notes.map((x) => (x.id === n.id ? n : x)) })
      setEdit(null)
    })

  const remove = (n: SegNote) =>
    run(async () => {
      if (!window.confirm(`Ștergi comentariul din ${cand(n.created_at)}?`)) return
      await deleteSegNote(n.id)
      t.setData({ ...data, notes: data.notes.filter((x) => x.id !== n.id) })
    })

  const field =
    'w-full rounded-btn border border-transparent bg-transparent px-3 py-2 text-row text-ink-1 placeholder:text-ink-4 hover:border-line-2 focus:border-accent focus:bg-paper-0'
  const link = 'text-sub font-semibold text-ink-3 hover:text-ink-1'

  return (
    <div className="mt-4 border-t border-line-1 pt-4">
      <p className="mb-1 text-row font-semibold text-ink-1">Comentarii</p>
      <div className="flex items-center gap-2 border-b border-line-1 pb-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && void add()}
          placeholder="Comentariu nou"
          aria-label="Comentariu nou"
          maxLength={400}
          className={field}
        />
        {body.trim() && (
          <button onClick={() => void add()} disabled={busy} className="shrink-0 rounded-full bg-info-fill px-3.5 py-1.5 text-sub font-semibold text-paper-0 disabled:opacity-50">
            Adaugă
          </button>
        )}
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-line-1">
          {list.map((n) =>
            edit?.id === n.id ? (
              <li key={n.id} className="py-3">
                <textarea
                  value={edit.body}
                  onChange={(e) => setEdit({ ...edit, body: e.target.value })}
                  aria-label="Modifică comentariul"
                  autoFocus
                  className="min-h-[64px] w-full rounded-btn border border-line-2 bg-paper-0 p-3 text-row text-ink-1 focus:border-accent"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <PrimaryButton onClick={() => void saveEdit()} disabled={busy}>
                    Salvează
                  </PrimaryButton>
                  <GhostButton onClick={() => setEdit(null)}>Renunță</GhostButton>
                </div>
              </li>
            ) : (
              <li key={n.id} className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sub font-semibold text-ink-3">{cand(n.created_at)}</span>
                  <span className="flex gap-3">
                    <button onClick={() => setEdit({ id: n.id, body: n.body })} className={link}>
                      Modifică
                    </button>
                    <button onClick={() => void remove(n)} className={`${link} hover:!text-neg`}>
                      Șterge
                    </button>
                  </span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-row text-ink-1">{n.body}</p>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  )
}

// ── Căminele ─────────────────────────────────────────────────────────────

const STARI: Stare[] = ['ns', 'ip', 'done']

function PointCard({ t, r, onOpen }: { t: T2; r: Row; onOpen: () => void }) {
  const p = r.point!
  const st = rowSt(t.values, r)
  return (
    <div className="grid content-start gap-2 rounded-card border border-line-2 bg-paper-0 p-4 shadow-e1">
      <button onClick={onOpen} className="text-left">
        <p className="text-row font-semibold text-ink-1">{p.name}</p>
        {p.location && <p className="text-sub text-ink-3">{p.location}</p>}
      </button>
      <SegmentedControl
        value={st}
        onChange={(s) => void t.setPointState(r, s)}
        options={STARI.map((s) => ({ value: s, label: STARE_LABEL[s] }))}
      />
      {p.note && (
        <button onClick={onOpen} className="whitespace-pre-wrap break-words text-left text-sub text-ink-2">
          {p.note}
        </button>
      )}
    </div>
  )
}

function PointPanel({ t, r, onClose }: { t: T2; r: Row; onClose: () => void }) {
  const p = r.point!
  const [note, setNote] = useState(p.note ?? '')
  const [busy, setBusy] = useState(false)
  const st = rowSt(t.values, r)
  async function save() {
    setBusy(true)
    try {
      const np = await savePointNote(p.id, note.trim() || null)
      t.setData({ ...t.data, points: t.data.points.map((x) => (x.id === np.id ? { ...x, note: np.note, updated_at: np.updated_at } : x)) })
      onClose()
    } catch (e) {
      toast(`Nu s-a salvat: ${e instanceof Error ? e.message : ((e as { message?: string })?.message ?? e)}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={p.name} onClose={onClose}>
      <p className="-mt-2 mb-4 text-row text-ink-3">{p.location}</p>
      <div className="mb-4 flex items-center gap-3">
        <SegmentedControl
          value={st}
          onChange={(s) => void t.setPointState(r, s)}
          options={STARI.map((s) => ({ value: s, label: STARE_LABEL[s] }))}
        />
        <Pill tone={STARE_TONE[st]}>{STARE_LABEL[st]}</Pill>
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-[110px] w-full rounded-btn border border-line-2 bg-paper-0 p-3 text-row text-ink-1 focus:border-accent"
        aria-label="Notă"
      />
      <div className="mt-4 flex gap-2">
        <PrimaryButton onClick={() => void save()} disabled={busy}>
          Salvează
        </PrimaryButton>
        <GhostButton onClick={onClose}>Renunță</GhostButton>
      </div>
    </Modal>
  )
}

/** Legenda traseului drept: tipurile de lucrare cu metrii lor, apoi stările. */
function Legenda({ t, byType }: { t: T2; byType: Record<string, number> }) {
  const cfg = t.data.tracker.config
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sub text-ink-3">
      {cfg.types.map((tp) => (
        <span key={tp.id} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-5 rounded" style={{ background: tp.color }} />
          {tp.short}
          {byType[tp.id] ? ` ${m1(byType[tp.id])}` : ''}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-5 rounded border-2 border-ink-3" />
        neînceput
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2 w-5 rounded"
          style={{ background: `repeating-linear-gradient(45deg, ${color.ink3} 0 3px, transparent 3px 6px)` }}
        />
        în lucru
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-5 rounded bg-ink-3" />
        finalizat
      </span>
    </div>
  )
}

/** Legenda hărții PT Tudor Vladimirescu, ca în schiță. */
function PtvLegend() {
  const it = (k: string, el: React.ReactNode) => (
    <span key={k} className="inline-flex items-center gap-1.5">
      {el}
      {k}
    </span>
  )
  const bar = (c: string) => <span className="inline-block h-2 w-5 rounded border-2 border-[#2E343B]" style={{ background: c }} />
  const dot = (c: string) => <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} />
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sub text-ink-3">
      {it('tur', bar('#D0362F'))}
      {it('retur', bar('#2456B8'))}
      {it('provizorat', <span className="inline-block w-5 border-t-[3px] border-dotted border-[#8B5CF6]" />)}
      {it('neînceput', dot('#9AA0A8'))}
      {it('în lucru', dot('#E0A63B'))}
      {it('finalizat', dot('#1A8F4F'))}
      {it('lucrare gata', dot('#4C8FD6'))}
      {it('cămin', <span className="inline-block h-2.5 w-2.5 rounded-[2px] border-2 border-[#2E343B] bg-[#D9DCD8]" />)}
    </div>
  )
}

// ── Fila ─────────────────────────────────────────────────────────────────

export function Harta({ t }: { t: T2 }) {
  const cfg = t.data.tracker.config
  const [view, setView] = useState('all')
  const [seg, setSeg] = useState<Segment | null>(null)
  const [pointKey, setPointKey] = useState<string | null>(null)
  const pts = t.model.groups.find((g) => g.kind === 'pts')
  const byType: Record<string, number> = {}
  for (const s of t.data.segments) byType[s.kind] = (byType[s.kind] ?? 0) + Number(s.length_m)
  const point = pointKey ? t.model.byKey.get(pointKey) : undefined
  // după o salvare, panoul arată mereu secțiunea din datele noi
  const segNow = seg ? (t.data.segments.find((s) => s.code === seg.code) ?? seg) : null

  return (
    <div className="space-y-4">
      <Card title="Traseu">
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Ce arată traseul">
          {[{ id: 'all', label: 'Stare generală' }, ...cfg.stages].map((g) => (
            <button
              key={g.id}
              onClick={() => setView(g.id)}
              aria-pressed={view === g.id}
              className={`rounded-full px-3 py-1.5 text-sub font-semibold transition-colors duration-[120ms] ease-std ${
                view === g.id ? 'bg-ink-1 text-paper-0' : 'bg-segment text-ink-2 hover:text-ink-1'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        {cfg.harta === 'ptv' ? (
          <PtvLegend />
        ) : (
          <Legenda t={t} byType={byType} />
        )}
        {cfg.harta === 'ptv' ? (
          <PtvMap t={t} view={view} onSegment={setSeg} />
        ) : (
          <Traseu t={t} view={view} onSegment={setSeg} onPoint={(r) => setPointKey(r.key)} />
        )}
      </Card>

      {pts && (
        <section>
          <h3 className="mb-3 text-card font-semibold text-ink-1">{pts.name}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pts.rows.map((r) => (
              <PointCard key={r.key} t={t} r={r} onOpen={() => setPointKey(r.key)} />
            ))}
          </div>
        </section>
      )}

      {segNow && <SegmentPanel t={t} seg={segNow} onClose={() => setSeg(null)} />}
      {point && <PointPanel t={t} r={point} onClose={() => setPointKey(null)} />}
    </div>
  )
}

// Fila „Tracker": o grilă ca foaia colectivă din HR. Stânga, fixă: lucrarea,
// UM, cantitatea, executatul, procentul și „Executat anterior". Dreapta: o
// coloană pe zi, de la începutul trackerului până azi. Scrii metrii direct în
// celulă; Enter și săgețile te mută, Escape renunță.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { toast } from '../../../components/Toast'
import { addExtraRow, deleteExtraRow } from '../../../data/trackerV2'
import { moveRow } from '../../../data/fundatii'
import { RandNou } from '../comun/Grila'
import {
  isDoneRow,
  progress,
  segPct,
  valOf,
  type Group,
  type Row,
  type RowVal,
} from '../../../domain/trackerV2'
import { pct, toNum } from '../../../lib/format'
import { ProgressBar } from '../../../components/ui'
import { PctPill, ToggleBtn, dt, nr } from './bits'
import type { T2 } from './state'
import { useComplet } from '../../../lib/nivel'

const LUNI = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie']
const ZI = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
const DAY_W = 42

/** Lățimile coloanelor fixe, după lățimea ecranului. */
function colsFor(w: number) {
  return w < 600 ? [120, 34, 46, 46, 50, 50] : w < 900 ? [170, 40, 64, 64, 62, 66] : [250, 40, 64, 64, 62, 66]
}

function addDay(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

interface DayInfo {
  d: string
  zi: number
  wd: number
  we: boolean
}

type Pos = { key: string; col: string } // col = 'ant' sau ziua

const cellBase = 'h-7 border-b border-r border-line-1 p-0 text-center align-middle tabular-nums'

const GridRow = memo(function GridRow({
  r,
  val,
  done,
  days,
  today,
  left,
  edit,
  armed,
  narrow,
  onCell,
  onDel,
  editor,
  moveTo,
  onMove,
}: {
  r: Row
  val: RowVal
  done: boolean
  days: DayInfo[]
  today: string
  left: CSSProperties[]
  edit: string | null
  armed: boolean
  narrow: boolean
  onCell: (key: string, col: string) => void
  onDel: (r: Row) => void
  editor: React.ReactNode
  /** secțiunile în care se poate muta un rând adăugat de om */
  moveTo?: { id: string; label: string }[]
  onMove?: (r: Row, section: string | null) => void
}) {
  const [moving, setMoving] = useState(false)
  // nivelul Execuție doar vede grila
  const complet = useComplet()
  const ecell = complet ? 'cursor-cell hover:shadow-[inset_0_0_0_1px_var(--color-line-3)]' : ''
  const total = val.ant + Object.values(val.d).reduce((a, b) => a + b, 0)
  const k = 'bg-paper-0'
  return (
    <tr className="group/row">
      <td style={left[0]} className={`${k} ${cellBase} !text-left ${done ? 'text-ink-3' : 'text-ink-1'}`} title={r.full}>
        <span className="flex items-center gap-1 pl-6 pr-1.5 max-sm:pl-3">
          {moving && moveTo && onMove ? (
            <select
              autoFocus
              value={r.extra?.section ?? ''}
              onChange={(e) => {
                setMoving(false)
                onMove(r, e.target.value || null)
              }}
              onBlur={() => setMoving(false)}
              aria-label={`Mută ${r.label} în`}
              className="h-6 min-w-0 flex-1 rounded border border-line-2 bg-paper-0 text-sub text-ink-1"
            >
              <option value="">{r.extra?.grp === 'sud' ? 'Sudură țeavă PEHD' : 'Lucrări adiționale'}</option>
              {moveTo.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate">{r.label}</span>
              {complet && r.extra?.custom && moveTo && (
                <button
                  type="button"
                  onClick={() => setMoving(true)}
                  aria-label={`Mută ${r.label}`}
                  title="Mută în altă secțiune"
                  className="shrink-0 rounded px-1 text-sub text-ink-4 opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-paper-1 hover:text-ink-1 focus:opacity-100"
                >
                  ⇅
                </button>
              )}
              {complet && r.extra?.custom && (
                <button
                  type="button"
                  onClick={() => onDel(r)}
                  aria-label={`Șterge ${r.label}`}
                  title="Șterge"
                  className={`shrink-0 rounded px-1 text-sub transition-opacity ${
                    armed ? 'bg-neg text-paper-0 opacity-100' : 'text-warn opacity-0 group-hover/row:opacity-100 hover:bg-neg-bg hover:text-neg focus:opacity-100'
                  }`}
                >
                  {armed ? 'Sigur?' : '✕'}
                </button>
              )}
            </>
          )}
        </span>
      </td>
      <td style={left[1]} className={`${k} ${cellBase} text-ink-3`}>
        {r.um}
      </td>
      <td style={left[2]} className={`${k} ${cellBase}`}>
        {r.cant !== null ? nr(r.cant) : ''}
      </td>
      <td style={left[3]} className={`${k} ${cellBase} font-semibold`}>
        {nr(total)}
      </td>
      <td style={left[4]} className={`${k} ${cellBase}`}>
        {r.cant !== null && (narrow ? pct(r.cant ? Math.min(1, total / r.cant) : 0) : <PctPill p={r.cant ? Math.min(1, total / r.cant) : 0} />)}
      </td>
      <td
        style={left[5]}
        className={`${k} ${cellBase} ${ecell} border-r-2 border-r-line-2`}
        onClick={complet ? () => onCell(r.key, 'ant') : undefined}
      >
        {edit === 'ant' ? editor : val.ant ? nr(val.ant) : ''}
      </td>
      {days.map((z) => {
        const x = val.d[z.d] ?? 0
        return (
          <td
            key={z.d}
            onClick={complet ? () => onCell(r.key, z.d) : undefined}
            className={`${cellBase} ${ecell} ${
              x ? 'bg-pos-bg' : z.we ? 'bg-paper-2' : 'bg-paper-0'
            } ${z.d === today ? 'shadow-[inset_2px_0_0_var(--color-accent),inset_-2px_0_0_var(--color-accent)]' : ''}`}
          >
            {edit === z.d ? editor : x ? nr(x) : ''}
          </td>
        )
      })}
    </tr>
  )
})

export function Grila({ t }: { t: T2 }) {
  const { model, values: v, today, start, data } = t
  const complet = useComplet()
  const [compact, setCompact] = useState(false)
  const [hideDone, setHideDone] = useState(false)
  const [pos, setPos] = useState<Pos | null>(null)
  const [draft, setDraft] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [W, setW] = useState(1200)
  const box = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // grila se deschide pe ziua de azi
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth
  }, [])

  const toate = useMemo(() => {
    let end = today < start ? start : today
    for (const c of data.cells) if (c.work_date && c.work_date > end) end = c.work_date
    const out: string[] = []
    for (let d = start; d <= end; d = addDay(d, 1)) out.push(d)
    return out
  }, [data.cells, today, start])
  const cuLucru = useMemo(() => new Set(data.cells.filter((c) => c.work_date && c.qty).map((c) => c.work_date!)), [data.cells])
  const days: DayInfo[] = useMemo(
    () =>
      toate
        .filter((d) => !compact || d >= today || cuLucru.has(d))
        .map((d) => {
          const wd = new Date(d + 'T12:00:00Z').getUTCDay()
          return { d, zi: Number(d.slice(8)), wd, we: wd === 0 || wd === 6 }
        }),
    [toate, compact, today, cuLucru]
  )
  const goale = toate.filter((d) => d < today && !cuLucru.has(d)).length
  const luni: { ym: string; n: number }[] = []
  for (const z of days) {
    const ym = z.d.slice(0, 7)
    const l = luni[luni.length - 1]
    if (l && l.ym === ym) l.n++
    else luni.push({ ym, n: 1 })
  }

  const nDone = model.rows.filter((r) => isDoneRow(v, r)).length
  // rândurile adăugate de om stau în secțiunea aleasă (dacă există), altfel în grupul lor
  const secIds = new Set(model.groups.filter((g) => g.kind !== 'x').map((g) => g.id))
  const inSec = (r: Row) => !!r.extra?.section && secIds.has(r.extra.section)
  const xs = model.rows.filter((r) => r.kind === 'x' && inSec(r))
  const grupe = model.groups.map((g) => ({
    g,
    rows: g.kind === 'x' ? g.rows.filter((r) => !inSec(r)) : [...g.rows, ...xs.filter((r) => r.extra!.section === g.id)],
  }))
  const moveTo = model.groups.filter((g) => g.kind !== 'x').map((g) => ({ id: g.id, label: g.name }))
  const shown: { g: Group; rows: Row[] }[] = grupe
    .map(({ g, rows }) => ({ g, rows: rows.filter((r) => !(hideDone && isDoneRow(v, r))) }))
    .filter((x) => x.rows.length > 0 || (x.g.id === 'adi' && !hideDone))
  const flat = shown.flatMap((x) => x.rows)
  const cols = ['ant', ...days.map((z) => z.d)]

  const widths = colsFor(W)
  // pe telefon doar denumirea stă pe loc; restul coloanelor fixe pleacă odată cu zilele
  const narrow = W < 600
  const left: CSSProperties[] = []
  let acc = 0
  widths.forEach((w, i) => {
    const fixed = !narrow || i === 0
    left.push({ minWidth: w, maxWidth: w, width: w, ...(fixed ? { position: 'sticky', left: acc, zIndex: 2 } : {}) })
    if (fixed) acc += w
  })

  function open(key: string, col: string) {
    const x = valOf(v, key)
    const cur = col === 'ant' ? x.ant : (x.d[col] ?? 0)
    setPos({ key, col })
    setDraft(cur ? String(cur).replace('.', ',') : '')
  }

  async function commit(p: Pos, raw: string): Promise<boolean> {
    const r = model.byKey.get(p.key)
    if (!r) return true
    const x = valOf(v, p.key)
    const old = p.col === 'ant' ? x.ant : (x.d[p.col] ?? 0)
    const s = raw.trim()
    const n = s === '' ? 0 : toNum(s)
    if (s !== '' && !/^[\d\s.,]+$/.test(s)) {
      setMsg('Scrie un număr, de exemplu 12,5.')
      return false
    }
    if (n === old) return true
    const err = await t.setCell(r, p.col === 'ant' ? null : p.col, n)
    setMsg(err)
    return !err
  }

  function move(p: Pos, dr: number, dc: number): Pos | null {
    if (dc) {
      const i = cols.indexOf(p.col) + dc
      return i >= 0 && i < cols.length ? { key: p.key, col: cols[i] } : null
    }
    const i = flat.findIndex((r) => r.key === p.key) + dr
    return i >= 0 && i < flat.length ? { key: flat[i].key, col: p.col } : null
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!pos) return
    const inp = e.currentTarget
    let dr = 0
    let dc = 0
    if (e.key === 'Escape') {
      e.preventDefault()
      setPos(null)
      return
    }
    if (e.key === 'Enter' || e.key === 'ArrowDown') dr = 1
    else if (e.key === 'ArrowUp') dr = -1
    else if (e.key === 'ArrowRight' && inp.selectionEnd === inp.value.length) dc = 1
    else if (e.key === 'ArrowLeft' && inp.selectionStart === 0) dc = -1
    else return
    e.preventDefault()
    const p = pos
    const next = move(p, dr, dc)
    const raw = draft
    setPos(null)
    void commit(p, raw).then((ok) => {
      if (ok && next) open(next.key, next.col)
    })
  }

  function onMove(r: Row, section: string | null) {
    const prev = data
    const id = r.extra!.id
    t.setData({ ...data, extras: data.extras.map((x) => (x.id === id ? { ...x, section } : x)) })
    moveRow(id, section).catch((e) => {
      t.setData(prev)
      toast(`Nu s-a mutat: ${e?.message ?? e}`)
    })
  }

  /** „+" pe secțiune: un rând nou, cu UM și cantitate, în secțiunea aceea. */
  async function addIn(section: string, r: { label: string; um: string; cant: number }) {
    try {
      const last = Math.max(0, ...data.extras.filter((x) => x.grp === 'adi').map((x) => x.sort_order))
      const row = await addExtraRow(data.tracker.id, { grp: 'adi', ...r, sort_order: last + 1, section })
      t.setData({ ...data, extras: [...data.extras, row] })
      setAdding(null)
    } catch (e) {
      setMsg(`Nu s-a salvat: ${(e as { message?: string })?.message ?? e}`)
    }
  }

  function onDel(r: Row) {
    const id = r.extra!.id
    if (armed !== id) {
      setArmed(id)
      window.setTimeout(() => setArmed((a) => (a === id ? null : a)), 4000)
      return
    }
    setArmed(null)
    const prev = data
    t.setData({
      ...data,
      extras: data.extras.filter((x) => x.id !== id),
      cells: data.cells.filter((c) => c.row_key !== r.key),
    })
    deleteExtraRow(data.tracker.id, id).catch((e) => {
      t.setData(prev)
      toast(`Nu s-a șters: ${e?.message ?? e}`)
    })
  }

  const editor = (
    <input
      autoFocus
      value={draft}
      inputMode="decimal"
      autoComplete="off"
      aria-label={pos ? `${model.byKey.get(pos.key)?.full}, ${pos.col === 'ant' ? 'executat anterior' : dt(pos.col)}` : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKey}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => {
        if (!pos) return
        const p = pos
        setPos(null)
        void commit(p, draft)
      }}
      className="block h-[27px] w-full border-0 bg-paper-0 p-0 text-center tabular-nums outline-2 -outline-offset-2 outline-accent"
    />
  )

  const pr = progress(v, model)
  const k = ''
  const head = 'sticky top-0 z-[3] border-b border-r border-line-1 bg-paper-1 text-th font-semibold text-ink-3'

  return (
    <div ref={wrap} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] max-w-[620px] flex-1">
          <div className="mb-1.5 flex items-baseline justify-between text-row text-ink-3">
            <span>Progres</span>
            <span className="tabular-nums">
              <b className="font-semibold text-ink-1">{pr.done}</b> din {pr.n} lucrări
            </span>
          </div>
          <div className="flex items-center gap-3">
            <ProgressBar donePct={pr.pct} tone="pos" className="flex-1" />
            <b className="min-w-[52px] text-right text-stat-sm font-bold tabular-nums text-ink-1">{pct(pr.pct)}</b>
          </div>
        </div>
        <ToggleBtn on={compact} onClick={() => setCompact(!compact)} disabled={!compact && !goale}>
          {compact ? `Arată toate zilele (${toate.length - days.length} ascunse)` : 'Ascunde zilele fără lucru'}
        </ToggleBtn>
        <ToggleBtn on={hideDone} onClick={() => setHideDone(!hideDone)} disabled={!hideDone && !nDone}>
          {hideDone ? `Arată lucrările terminate (${nDone})` : 'Ascunde lucrările terminate'}
        </ToggleBtn>
      </div>

      {msg && <p className="rounded-btn bg-warn-bg px-3 py-2 text-row text-warn">{msg}</p>}

      <div
        ref={box}
        className="max-h-[calc(100dvh-260px)] min-h-[320px] w-fit max-w-full overflow-auto rounded-card border border-line-2 bg-paper-0"
      >
        <table className="w-max border-separate border-spacing-0 text-row">
          <thead>
            <tr>
              {['Denumire lucrare', 'UM', 'Cantitate', 'Executat total', '% realizat', 'Executat anterior'].map((h, i) => (
                <th
                  key={h}
                  rowSpan={2}
                  style={left[i]}
                  className={`${head} !z-[5] px-1 leading-tight ${i === 0 ? 'px-2.5 text-left' : ''} ${i === 5 ? 'border-r-2 border-r-line-2' : ''}`}
                >
                  {h}
                </th>
              ))}
              {luni.map((m) => (
                <th key={m.ym} colSpan={m.n} className={`${head} h-7 text-left text-ink-1`}>
                  <span className="sticky inline-block px-2.5" style={{ left: acc }}>
                    {m.n > 3 ? `${LUNI[Number(m.ym.slice(5)) - 1]} ${m.ym.slice(0, 4)}` : LUNI[Number(m.ym.slice(5)) - 1].slice(0, 3)}
                  </span>
                </th>
              ))}
            </tr>
            <tr>
              {days.map((z) => (
                <th
                  key={z.d}
                  title={dt(z.d)}
                  style={{ top: 28, minWidth: DAY_W, width: DAY_W }}
                  className={`${head} h-[38px] text-ink-1 ${z.d === today ? '!bg-accent-soft !text-accent-ink' : z.we ? '!bg-paper-2' : ''}`}
                >
                  {z.zi}
                  <span className="block text-meta font-normal text-ink-3">{ZI[z.wd]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ g, rows }) => {
              const gc =
                g.kind === 'seg'
                  ? { um: 'ml', c: g.seg!.length_m ? nr(g.seg!.length_m) : '?', x: '', p: narrow ? pct(segPct(v, g)) : <PctPill p={segPct(v, g)} /> }
                  : g.kind === 'pts'
                    ? (() => {
                        const dn = g.rows.filter((r) => isDoneRow(v, r)).length
                        return { um: 'buc', c: String(g.rows.length), x: String(dn), p: narrow ? pct(g.rows.length ? dn / g.rows.length : 0) : <PctPill p={g.rows.length ? dn / g.rows.length : 0} /> }
                      })()
                    : { um: '', c: '', x: '', p: null }
              const gcell = `${k} h-[30px] border-b border-r border-line-1 bg-paper-2 text-center align-middle font-semibold tabular-nums`
              return [
                <tr key={`g-${g.id}`}>
                  <td style={left[0]} className={`${gcell} !text-left`} title={g.name}>
                    <span className="flex items-center gap-1.5 px-2.5">
                      {g.seg && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.typeColor(g.seg.kind) }} />}
                      <span className="shrink-0 text-ink-1">{g.name}</span>
                      {g.sub && <span className="truncate text-sub font-normal text-ink-3">{g.sub}</span>}
                      <span className="flex-1" />
                      {complet && g.kind !== 'x' && (
                        <button
                          type="button"
                          onClick={() => setAdding(adding === g.id ? null : g.id)}
                          aria-label={`Adaugă lucrare în ${g.name}`}
                          title="Adaugă lucrare"
                          className="shrink-0 rounded px-1 text-row font-normal leading-none text-ink-4 transition-colors hover:bg-paper-0 hover:text-accent-ink"
                        >
                          +
                        </button>
                      )}
                    </span>
                  </td>
                  <td style={left[1]} className={`${gcell} text-ink-3`}>
                    {gc.um}
                  </td>
                  <td style={left[2]} className={gcell}>
                    {gc.c}
                  </td>
                  <td style={left[3]} className={gcell}>
                    {gc.x}
                  </td>
                  <td style={left[4]} className={gcell}>
                    {gc.p}
                  </td>
                  <td style={left[5]} className={`${gcell} border-r-2 border-r-line-2`} />
                  <td colSpan={days.length} className="border-b border-line-1 bg-paper-2" />
                </tr>,
                ...rows.map((r) => (
                  <GridRow
                    key={r.key}
                    r={r}
                    val={valOf(v, r.key)}
                    done={isDoneRow(v, r)}
                    days={days}
                    today={today}
                    left={left}
                    edit={pos?.key === r.key ? pos.col : null}
                    armed={armed === r.extra?.id}
                    narrow={narrow}
                    onCell={open}
                    onDel={onDel}
                    editor={pos?.key === r.key ? editor : null}
                    moveTo={r.extra?.custom ? moveTo : undefined}
                    onMove={onMove}
                  />
                )),
                adding === g.id ? (
                  <tr key={`a-${g.id}`}>
                    <td colSpan={6} style={{ position: 'sticky', left: 0, zIndex: 2 }} className="border-b border-r-2 border-line-1 border-r-line-2 bg-paper-1 p-1.5">
                      <RandNou doar={false} onCancel={() => setAdding(null)} onAdd={(r) => addIn(g.id, r)} />
                    </td>
                    <td colSpan={days.length} className="border-b border-line-1 bg-paper-1" />
                  </tr>
                ) : null,
              ]
            })}
          </tbody>
        </table>
      </div>

      {complet && <AdaugaLucrare t={t} />}
    </div>
  )
}

/** „Adaugă lucrare adițională": un rând nou în „Lucrări adiționale", cu cantitate. */
function AdaugaLucrare({ t }: { t: T2 }) {
  const [den, setDen] = useState('')
  const [um, setUm] = useState('')
  const [cant, setCant] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field =
    'h-10 w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const c = toNum(cant)
    if (!den.trim() || !(c > 0)) {
      setErr('Scrie denumirea și o cantitate mai mare decât 0.')
      return
    }
    setBusy(true)
    try {
      const last = Math.max(0, ...t.data.extras.filter((x) => x.grp === 'adi').map((x) => x.sort_order))
      const row = await addExtraRow(t.data.tracker.id, {
        grp: 'adi',
        label: den.trim().slice(0, 80),
        um: (um.trim() || 'ml').slice(0, 12),
        cant: c,
        sort_order: last + 1,
      })
      t.setData({ ...t.data, extras: [...t.data.extras, row] })
      setDen('')
      setUm('')
      setCant('')
      setErr(null)
    } catch (e2) {
      setErr(`Nu s-a salvat: ${(e2 as { message?: string })?.message ?? e2}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="rounded-card border border-line-2 bg-paper-0 p-4 shadow-e1">
      <summary className="cursor-pointer text-row font-semibold text-accent-ink">Adaugă lucrare adițională</summary>
      <form onSubmit={(e) => void add(e)} className="mt-3 flex flex-wrap items-end gap-2.5">
        <label className="flex min-w-[200px] flex-[2] flex-col gap-1 text-sub text-ink-3">
          Denumire
          <input value={den} onChange={(e) => setDen(e.target.value)} maxLength={80} className={field} />
        </label>
        <label className="flex w-24 flex-col gap-1 text-sub text-ink-3">
          UM
          <input value={um} onChange={(e) => setUm(e.target.value)} maxLength={12} placeholder="ml" className={field} />
        </label>
        <label className="flex w-28 flex-col gap-1 text-sub text-ink-3">
          Cantitate
          <input value={cant} onChange={(e) => setCant(e.target.value)} inputMode="decimal" className={field} />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="h-10 rounded-btn bg-accent px-4 text-row font-semibold text-paper-0 hover:bg-accent-hover disabled:opacity-50"
        >
          Adaugă lucrare
        </button>
      </form>
      {err && <p className="mt-2 text-row text-neg">{err}</p>}
    </details>
  )
}


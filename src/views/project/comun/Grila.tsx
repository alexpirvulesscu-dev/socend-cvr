// Fila „Tracker", comună tuturor trackerelor: grila ca foaia colectivă din HR.
// Stânga, fixă: lucrarea, UM, cantitatea, executatul, % și „Executat anterior".
// Rândurile mari sunt grupurile (tipuri de fundații, capitole, zone), sub ele
// lucrările. Dreapta: o coloană pe zi, de la începutul trackerului până azi.
// Trackerul dă grupurile, rândurile și regulile (`GridSpec`); grila doar le arată.
import { useEffect, useLayoutEffect, useRef, useState, useMemo, type CSSProperties, type ReactNode } from 'react'
import { toast } from '../../../components/Toast'
import { ProgressBar } from '../../../components/ui'
import { addAdit, moveRow } from '../../../data/fundatii'
import { deleteExtraRow } from '../../../data/trackerV2'
import type { Adit } from '../../../domain/situatii'
import { tot, valOf, type Cell, type Values } from '../../../domain/trackerV2'
import { num, pct, toNum } from '../../../lib/format'
import { PctPill, ToggleBtn, dt, nr } from '../tracker/bits'
import { useComplet } from '../../../lib/nivel'

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

/** Cantitatea care se schimbă din grilă (un tip de fundații, o poziție din ofertă). */
export interface GQty {
  id: string
  value: number
}

export interface GRow {
  key: string
  label: ReactNode
  /** detaliul mic de lângă denumire („110,13 kg", „suplimentar") */
  det?: string
  um: string
  cant: number
  /** numele întreg, pentru mesaje și cititoare de ecran */
  full: string
  aditId?: string
  qty?: GQty
  /** rândul se poate șterge din grilă (lucrările zonelor) */
  removable?: boolean
}

export interface GGroup {
  id: string
  label: string
  title?: string
  um?: string
  /** cantitatea grupului, scrisă de mână (fundații) */
  qty?: GQty
  /** cantitatea grupului, doar afișată (zone: câte lucrări are) */
  cant?: number
  exec?: number
  pct?: number
  ant?: number
  rows: GRow[]
}

export interface GridSpec {
  start: string
  today: string
  cells: Cell[]
  v: Values
  groups: GGroup[]
  /** p: procentul, când nu e simplu n / nt (poziții: media) */
  progress: { n: number; nt: number; unit: string; p?: number }
  rowDone: (key: string) => boolean
  setCell: (key: string, date: string | null, n: number) => Promise<string | null>
  setQty?: (id: string, n: number) => Promise<string | null>
  /** lucrările adiționale (beneficiar); fără ele, grila nu are formularul */
  adit?: {
    trackerId: string
    list: Adit[]
    set: (list: Adit[], cells?: Cell[]) => void
  }
  /** „Scrie un număr, de exemplu 2." */
  hint?: string
  /** „+" pe secțiune adaugă o lucrare doar cu nume (zone); fără el, un rând simplu cu UM și cantitate */
  addItem?: (groupId: string, name: string) => Promise<string | null>
  /** șterge un rând marcat `removable` */
  removeRow?: (key: string) => Promise<string | null>
  /** executatul poate trece peste cantitate (galerie: „peste ofertă") */
  peste?: boolean
  /** fără prețuri: nu arată formularul „Adaugă lucrare adițională" */
  faraPret?: boolean
  /** secțiunea în care stau lucrările adiționale fără secțiune (galerie: capitolul „Lucrări adiționale") */
  aditIn?: string
}

const LUNI = ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie']
const ZI = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
const DAY_W = 42

function colsFor(w: number) {
  return w < 600 ? [130, 34, 50, 50, 50, 54] : w < 900 ? [180, 40, 64, 64, 62, 70] : [260, 40, 70, 70, 62, 74]
}

function addDay(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

type Pos = { key: string; col: string } // col = 'ant' sau ziua
const cellBase = 'h-7 border-b border-r border-line-1 p-0 text-center align-middle tabular-nums'

export function Grila({ g: t }: { g: GridSpec }) {
  const { today, start } = t
  // nivelul Execuție doar vede grila: fără celule de scris, fără adăugat sau șters
  const complet = useComplet()
  const ecell = complet ? 'cursor-cell hover:shadow-[inset_0_0_0_1px_var(--color-line-3)]' : ''
  const m = { v: t.v }
  const rowDone = (key: string) => {
    if (!key.startsWith('x|')) return t.rowDone(key)
    const a = t.adit?.list.find((x) => `x|${x.id}` === key)
    return !!a && a.cant > 0 && tot(t.v, key) >= a.cant
  }
  const [compact, setCompact] = useState(false)
  const [hideDone, setHideDone] = useState(false)
  const [pos, setPos] = useState<Pos | null>(null)
  const [draft, setDraft] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [qtyEdit, setQtyEdit] = useState<{ tip: string; v: string; label: string; old: number } | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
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
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth
  }, [])

  const toate = useMemo(() => {
    let end = today < start ? start : today
    for (const c of t.cells) if (c.work_date && c.work_date > end) end = c.work_date
    const out: string[] = []
    for (let d = start; d <= end; d = addDay(d, 1)) out.push(d)
    return out
  }, [t.cells, today, start])
  const cuLucru = useMemo(() => new Set(t.cells.filter((c) => c.work_date).map((c) => c.work_date!)), [t.cells])
  const days = toate
    .filter((d) => !compact || d >= today || cuLucru.has(d))
    .map((d) => {
      const wd = new Date(d + 'T12:00:00Z').getUTCDay()
      return { d, zi: Number(d.slice(8)), wd, we: wd === 0 || wd === 6 }
    })
  const goale = toate.filter((d) => d < today && !cuLucru.has(d)).length
  const luni: { ym: string; n: number }[] = []
  for (const z of days) {
    const ym = z.d.slice(0, 7)
    const l = luni[luni.length - 1]
    if (l && l.ym === ym) l.n++
    else luni.push({ ym, n: 1 })
  }

  // grupurile trackerului, fiecare cu rândurile adăugate de om în el, apoi
  // lucrările adiționale care nu stau încă într-o secțiune
  const adit = t.adit?.list ?? []
  const ids = new Set(t.groups.map((g) => g.id))
  const xRow = (a: Adit): GRow => ({
    key: `x|${a.id}`,
    label: a.label,
    det: a.plain ? undefined : complet ? `adițional · ${num(a.pu, 2)} lei / ${a.um}` : 'adițional',
    um: a.um,
    cant: a.cant,
    full: a.label,
    aditId: a.id,
  })
  const home = t.aditIn && ids.has(t.aditIn) ? t.aditIn : null
  const secOf = (a: Adit) => (a.section && ids.has(a.section) ? a.section : home)
  const libere = adit.filter((a) => !secOf(a))
  const grupuri: GGroup[] = [
    ...t.groups.map((g) => ({ ...g, rows: [...g.rows, ...adit.filter((a) => secOf(a) === g.id).map(xRow)] })),
    ...(libere.length
      ? [
          {
            id: 'adit',
            label: 'Lucrări adiționale',
            rows: libere.map((a) => ({ ...xRow(a), det: complet ? `${num(a.pu, 2)} lei / ${a.um}` : undefined })),
          },
        ]
      : []),
  ]
  const canAdd = complet && !!(t.addItem || t.adit)
  const nDone = grupuri.flatMap((g) => g.rows).filter((r) => rowDone(r.key)).length
  const shown = grupuri
    .map((g) => ({ ...g, rows: g.rows.filter((r) => !(hideDone && rowDone(r.key))) }))
    .filter((g) => g.rows.length > 0)
  const flat = shown.flatMap((g) => g.rows)
  const cols = ['ant', ...days.map((z) => z.d)]

  const widths = colsFor(W)
  const narrow = W < 600
  const left: CSSProperties[] = []
  let acc = 0
  widths.forEach((w, i) => {
    const fixed = !narrow || i === 0
    left.push({ minWidth: w, maxWidth: w, width: w, ...(fixed ? { position: 'sticky', left: acc, zIndex: 2 } : {}) })
    if (fixed) acc += w
  })

  function open(key: string, col: string) {
    if (!complet) return
    const x = valOf(m.v, key)
    const cur = col === 'ant' ? x.ant : (x.d[col] ?? 0)
    setPos({ key, col })
    setDraft(cur ? String(cur).replace('.', ',') : '')
  }

  async function commit(p: Pos, raw: string): Promise<boolean> {
    const x = valOf(m.v, p.key)
    const old = p.col === 'ant' ? x.ant : (x.d[p.col] ?? 0)
    const s = raw.trim()
    if (s !== '' && !/^[\d\s.,]+$/.test(s)) {
      setMsg(t.hint ?? 'Scrie un număr, de exemplu 2.')
      return false
    }
    const n = s === '' ? 0 : toNum(s)
    if (n === old) return true
    const row = flat.find((r) => r.key === p.key)
    if (row && !t.peste && p.key.startsWith('x|') && row.cant > 0) {
      const total = Math.round((tot(m.v, p.key) - old + n) * 1000) / 1000
      if (total > row.cant) {
        setMsg(`${row.full}: cantitatea este ${nr(row.cant)} ${row.um}. Cu această valoare ar fi ${nr(total)}.`)
        return false
      }
    }
    const err = await t.setCell(p.key, p.col === 'ant' ? null : p.col, n)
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

  async function commitQty() {
    if (!qtyEdit || !t.setQty) return
    const { tip, v, label, old } = qtyEdit
    setQtyEdit(null)
    const n = toNum(v)
    if (n === old) return
    const err = await t.setQty(tip, n)
    setMsg(err ? `${label}: ${err}` : null)
  }

  /** Primul click armează („Sigur?"), al doilea execută. */
  function arm(id: string): boolean {
    if (armed === id) {
      setArmed(null)
      return true
    }
    setArmed(id)
    window.setTimeout(() => setArmed((a) => (a === id ? null : a)), 4000)
    return false
  }

  async function onRemove(r: GRow) {
    if (r.aditId) return onDel(r.aditId)
    if (!arm(r.key) || !t.removeRow) return
    const err = await t.removeRow(r.key)
    if (err) setMsg(err)
  }

  function onMove(id: string, section: string | null) {
    setMoving(null)
    if (!t.adit) return
    const A = t.adit
    const prev = A.list
    A.set(prev.map((x) => (x.id === id ? { ...x, section } : x)))
    moveRow(id, section).catch((e) => {
      A.set(prev)
      toast(`Nu s-a mutat: ${errMsg(e)}`)
    })
  }

  function onDel(id: string) {
    if (!arm(id)) return
    if (!t.adit) return
    const A = t.adit
    const prev = A.list
    const prevCells = t.cells
    A.set(
      prev.filter((x) => x.id !== id),
      t.cells.filter((c) => c.row_key !== `x|${id}`)
    )
    deleteExtraRow(A.trackerId, id).catch((e) => {
      A.set(prev, prevCells)
      toast(`Nu s-a șters: ${errMsg(e)}`)
    })
  }

  /** Rând simplu (fără preț) în secțiunea `section`, ca lucrare adăugată de om. */
  async function addSimplu(section: string, r: { label: string; um: string; cant: number }): Promise<string | null> {
    if (!t.adit) return null
    const A = t.adit
    try {
      const row = await addAdit(A.trackerId, { ...r, pu: 0, sort_order: A.list.length + 1, section, plain: true })
      A.set([...A.list, row])
      return null
    } catch (e) {
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  /** Cantitatea din contract, schimbată direct în grilă. */
  function qtyCell(q: GQty, label: string, cls: string) {
    if (qtyEdit?.tip === q.id)
      return (
        <input
          autoFocus
          value={qtyEdit.v}
          inputMode="decimal"
          aria-label={`Cantitate contract ${label}`}
          onChange={(e) => setQtyEdit({ ...qtyEdit, v: e.target.value })}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setQtyEdit(null)
          }}
          onBlur={() => void commitQty()}
          className={`block w-full border-0 bg-paper-0 p-0 text-center tabular-nums outline-2 -outline-offset-2 outline-accent ${cls}`}
        />
      )
    return (
      <button
        type="button"
        onClick={() => setQtyEdit({ tip: q.id, v: String(q.value).replace('.', ','), label, old: q.value })}
        aria-label={`Cantitate contract ${label}: ${nr(q.value)}`}
        className={`w-full cursor-cell tabular-nums underline decoration-line-3 decoration-dotted underline-offset-4 hover:bg-paper-1 ${cls}`}
      >
        {nr(q.value)}
      </button>
    )
  }

  const editor = (
    <input
      autoFocus
      value={draft}
      inputMode="decimal"
      autoComplete="off"
      aria-label={pos ? `${flat.find((r) => r.key === pos.key)?.full}, ${pos.col === 'ant' ? 'executat anterior' : dt(pos.col)}` : undefined}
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

  const { n, nt } = t.progress
  const pr = t.progress.p ?? (nt ? n / nt : 0)
  const head = 'sticky top-0 z-[3] border-b border-r border-line-1 bg-paper-1 text-th font-semibold text-ink-3'
  const gcell = 'h-[30px] border-b border-r border-line-1 bg-paper-2 text-center align-middle font-semibold tabular-nums'
  const pctCell = (p: number) => (narrow ? pct(p) : <PctPill p={p} />)

  return (
    <div ref={wrap} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] max-w-[620px] flex-1">
          <div className="mb-1.5 flex items-baseline justify-between text-row text-ink-3">
            <span>Progres</span>
            <span className="tabular-nums">
              <b className="font-semibold text-ink-1">{n}</b> din {nt} {t.progress.unit}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <ProgressBar donePct={pr} tone="pos" className="flex-1" />
            <b className="min-w-[52px] text-right text-stat-sm font-bold tabular-nums text-ink-1">{pct(pr)}</b>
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
              {luni.map((l) => (
                <th key={l.ym} colSpan={l.n} className={`${head} h-7 text-left text-ink-1`}>
                  <span className="sticky inline-block px-2.5" style={{ left: acc }}>
                    {l.n > 3 ? `${LUNI[Number(l.ym.slice(5)) - 1]} ${l.ym.slice(0, 4)}` : LUNI[Number(l.ym.slice(5)) - 1].slice(0, 3)}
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
            {shown.map((g) => [
                <tr key={`g-${g.id}`}>
                  <td style={left[0]} className={`${gcell} !text-left`} title={g.title}>
                    <span className="flex items-center gap-1 px-2.5">
                      <span className="min-w-0 flex-1 truncate text-ink-1">{g.label}</span>
                      {canAdd && g.id !== 'adit' && (
                        <button
                          type="button"
                          onClick={() => setAdding(adding === g.id ? null : g.id)}
                          aria-label={`Adaugă lucrare în ${g.label}`}
                          title="Adaugă lucrare"
                          className="shrink-0 rounded px-1 text-row font-normal leading-none text-ink-4 transition-colors hover:bg-paper-0 hover:text-accent-ink"
                        >
                          +
                        </button>
                      )}
                    </span>
                  </td>
                  <td style={left[1]} className={`${gcell} text-ink-3`}>
                    {g.um ?? ''}
                  </td>
                  <td style={left[2]} className={`${gcell} ${g.qty ? '!p-0' : ''}`}>
                    {g.qty && complet ? qtyCell(g.qty, g.label, 'h-[29px] font-semibold') : g.qty ? nr(g.qty.value) : g.cant !== undefined ? nr(g.cant) : ''}
                  </td>
                  <td style={left[3]} className={gcell}>
                    {g.exec !== undefined ? nr(g.exec) : ''}
                  </td>
                  <td style={left[4]} className={gcell}>
                    {g.pct !== undefined ? pctCell(g.pct) : ''}
                  </td>
                  <td style={left[5]} className={`${gcell} border-r-2 border-r-line-2`}>
                    {g.ant ? nr(g.ant) : ''}
                  </td>
                  <td colSpan={days.length} className="border-b border-line-1 bg-paper-2" />
                </tr>,
                ...g.rows.map((r) => {
                  const val = valOf(m.v, r.key)
                  const total = tot(m.v, r.key)
                  const gata = rowDone(r.key)
                  const ed = pos?.key === r.key ? pos.col : null
                  return (
                    <tr key={r.key} className="group/row">
                      <td style={left[0]} className={`bg-paper-0 ${cellBase} !text-left ${gata ? 'text-ink-3' : 'text-ink-1'}`} title={r.full}>
                        <span className="flex items-center gap-1.5 pl-6 pr-1.5 max-sm:pl-3">
                          {moving === r.aditId && t.adit ? (
                            <select
                              autoFocus
                              value={adit.find((a) => a.id === r.aditId)?.section ?? home ?? ''}
                              onChange={(e) => onMove(r.aditId!, e.target.value || null)}
                              onBlur={() => setMoving(null)}
                              aria-label={`Mută ${r.label} în`}
                              className="h-6 min-w-0 flex-1 rounded border border-line-2 bg-paper-0 text-sub text-ink-1"
                            >
                              {!home && !adit.find((a) => a.id === r.aditId)?.plain && <option value="">Lucrări adiționale</option>}
                              {t.groups.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <>
                              <span className="min-w-0 truncate">{r.label}</span>
                              {r.det && <span className="min-w-0 shrink truncate text-sub text-ink-4 max-sm:hidden">{r.det}</span>}
                              <span className="flex-1" />
                              {complet && r.aditId && t.adit && (
                                <button
                                  type="button"
                                  onClick={() => setMoving(r.aditId!)}
                                  aria-label={`Mută ${r.label}`}
                                  title="Mută în altă secțiune"
                                  className="shrink-0 rounded px-1 text-sub text-ink-4 opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-paper-1 hover:text-ink-1 focus:opacity-100"
                                >
                                  ⇅
                                </button>
                              )}
                              {complet && (r.aditId || (r.removable && t.removeRow)) && (
                                <button
                                  type="button"
                                  onClick={() => void onRemove(r)}
                                  aria-label={`Șterge ${r.label}`}
                                  title="Șterge"
                                  className={`shrink-0 rounded px-1 text-sub transition-opacity ${
                                    armed === (r.aditId ?? r.key)
                                      ? 'bg-neg text-paper-0 opacity-100'
                                      : 'text-warn opacity-0 group-hover/row:opacity-100 hover:bg-neg-bg hover:text-neg focus:opacity-100'
                                  }`}
                                >
                                  {armed === (r.aditId ?? r.key) ? 'Sigur?' : '✕'}
                                </button>
                              )}
                            </>
                          )}
                        </span>
                      </td>
                      <td style={left[1]} className={`bg-paper-0 ${cellBase} text-ink-3`}>
                        {r.um}
                      </td>
                      <td style={left[2]} className={`bg-paper-0 ${cellBase} ${r.qty && complet ? '!p-0' : ''}`}>
                        {r.qty && complet ? qtyCell(r.qty, r.full, 'h-[27px]') : r.cant ? nr(r.cant) : ''}
                      </td>
                      <td style={left[3]} className={`bg-paper-0 ${cellBase} font-semibold`}>
                        {nr(total)}
                      </td>
                      <td style={left[4]} className={`bg-paper-0 ${cellBase}`}>
                        {r.cant ? pctCell(Math.min(1, total / r.cant)) : null}
                      </td>
                      <td
                        style={left[5]}
                        className={`bg-paper-0 ${cellBase} ${ecell} border-r-2 border-r-line-2`}
                        onClick={() => open(r.key, 'ant')}
                      >
                        {ed === 'ant' ? editor : val.ant ? nr(val.ant) : ''}
                      </td>
                      {days.map((z) => {
                        const x = val.d[z.d] ?? 0
                        return (
                          <td
                            key={z.d}
                            onClick={() => open(r.key, z.d)}
                            className={`${cellBase} ${ecell} ${
                              x ? 'bg-pos-bg' : z.we ? 'bg-paper-2' : 'bg-paper-0'
                            } ${z.d === today ? 'shadow-[inset_2px_0_0_var(--color-accent),inset_-2px_0_0_var(--color-accent)]' : ''}`}
                          >
                            {ed === z.d ? editor : x ? nr(x) : ''}
                          </td>
                        )
                      })}
                    </tr>
                  )
                }),
                adding === g.id ? (
                  <tr key={`a-${g.id}`}>
                    <td colSpan={6} style={{ position: 'sticky', left: 0, zIndex: 2 }} className="border-b border-r-2 border-line-1 border-r-line-2 bg-paper-1 p-1.5">
                      <RandNou
                        doar={!!t.addItem}
                        onCancel={() => setAdding(null)}
                        onAdd={async (r) => {
                          const err = t.addItem ? await t.addItem(g.id, r.label) : await addSimplu(g.id, r)
                          if (err) setMsg(err)
                          else setAdding(null)
                        }}
                      />
                    </td>
                    <td colSpan={days.length} className="border-b border-line-1 bg-paper-1" />
                  </tr>
                ) : null,
              ])}
          </tbody>
        </table>
      </div>

      {complet && t.adit && !t.faraPret && <AdaugaAdit a={t.adit} />}
    </div>
  )
}

/** „Adaugă lucrare adițională": un rând nou, cu cantitate și preț (doar beneficiar). */
function AdaugaAdit({ a }: { a: NonNullable<GridSpec['adit']> }) {
  const [den, setDen] = useState('')
  const [um, setUm] = useState('')
  const [cant, setCant] = useState('')
  const [pu, setPu] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field =
    'h-10 w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const c = toNum(cant)
    const p = toNum(pu)
    if (!den.trim() || !(c > 0) || !(p >= 0)) {
      setErr('Scrie denumirea, o cantitate mai mare decât 0 și prețul.')
      return
    }
    setBusy(true)
    try {
      const row = await addAdit(a.trackerId, {
        label: den.trim().slice(0, 80),
        um: (um.trim() || 'buc').slice(0, 12),
        cant: c,
        pu: p,
        sort_order: a.list.length + 1,
      })
      a.set([...a.list, row])
      setDen('')
      setUm('')
      setCant('')
      setPu('')
      setErr(null)
    } catch (e2) {
      setErr(`Nu s-a salvat: ${errMsg(e2)}`)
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
          <input value={um} onChange={(e) => setUm(e.target.value)} maxLength={12} placeholder="buc" className={field} />
        </label>
        <label className="flex w-28 flex-col gap-1 text-sub text-ink-3">
          Cantitate
          <input value={cant} onChange={(e) => setCant(e.target.value)} inputMode="decimal" className={field} />
        </label>
        <label className="flex w-32 flex-col gap-1 text-sub text-ink-3">
          PU (lei)
          <input value={pu} onChange={(e) => setPu(e.target.value)} inputMode="decimal" className={field} />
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

/** Formularul „+" de pe secțiune: denumirea (și UM + cantitatea, la rândurile simple). */
export function RandNou({
  doar,
  onAdd,
  onCancel,
}: {
  /** doar denumirea (lucrările zonelor) */
  doar: boolean
  onAdd: (r: { label: string; um: string; cant: number }) => Promise<void>
  onCancel: () => void
}) {
  const [den, setDen] = useState('')
  const [um, setUm] = useState('buc')
  const [cant, setCant] = useState(doar ? '1' : '')
  const [busy, setBusy] = useState(false)
  const c = toNum(cant)
  const ok = den.trim() && (doar || c > 0)
  const f = 'h-7 min-w-0 rounded border border-line-2 bg-paper-0 px-2 text-sub text-ink-1 focus:border-accent'
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ok || busy) return
        setBusy(true)
        await onAdd({ label: den.trim().slice(0, 80), um: (um.trim() || 'buc').slice(0, 12), cant: doar ? 1 : c })
        setBusy(false)
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <input autoFocus value={den} onChange={(e) => setDen(e.target.value)} placeholder="Denumire" aria-label="Denumire" className={`${f} flex-1`} />
      {!doar && (
        <>
          <input value={um} onChange={(e) => setUm(e.target.value)} aria-label="UM" className={`${f} w-14`} />
          <input value={cant} onChange={(e) => setCant(e.target.value)} placeholder="Cant." aria-label="Cantitate" inputMode="decimal" className={`${f} w-16 tabular-nums`} />
        </>
      )}
      <button type="submit" disabled={!ok || busy} className="h-7 shrink-0 rounded bg-accent px-2.5 text-sub font-semibold text-paper-0 disabled:opacity-45">
        Adaugă
      </button>
      <button type="button" onClick={onCancel} aria-label="Renunță" className="h-7 shrink-0 rounded px-1.5 text-sub text-ink-3 hover:text-ink-1">
        ✕
      </button>
    </form>
  )
}

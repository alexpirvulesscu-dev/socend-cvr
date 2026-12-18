// Starea comună a filelor trackerului v2: datele, modelul și valorile,
// plus scrierile cu actualizare optimistă.
import { useMemo } from 'react'
import { toast } from '../../../components/Toast'
import { azi } from '../../../data/tracker'
import {
  clearRow,
  saveCell,
  saveSegLength,
  savePointStatus,
  type TrackerV2Data,
} from '../../../data/trackerV2'
import type { Segment, Stare } from '../../../domain/tracker'
import {
  buildModel,
  checkCell,
  fitCells,
  isDoneRow,
  stagesOf,
  wKey,
  tot,
  valOf,
  valuesOf,
  withCell,
  type Cell,
  type Model,
  type Row,
  type Values,
} from '../../../domain/trackerV2'

export interface T2 {
  data: TrackerV2Data
  setData: (d: TrackerV2Data) => void
  model: Model
  values: Values
  today: string
  /** începutul grilei (config.start) */
  start: string
  typeColor: (kind: string) => string
  /** scrie o celulă; întoarce mesajul de eroare, dacă e unul */
  setCell: (r: Row, date: string | null, n: number) => Promise<string | null>
  /** „Bifează gata" / „✓ Gata" din panoul secțiunii */
  toggleDone: (r: Row) => Promise<void>
  /** comutatorul Neînceput / În lucru / Finalizat al unui cămin */
  setPointState: (r: Row, st: Stare) => Promise<void>
  /** lungimea unei secțiuni, din panoul ei din Hartă */
  setLength: (s: Segment, m: number) => Promise<string | null>
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

/** Celulele, ca listă, după ce rândul `key` primește valorile `v`. */
function cellsWith(data: TrackerV2Data, key: string, v: Values) {
  const x = valOf(v, key)
  const rest = data.cells.filter((c) => c.row_key !== key)
  const own: Cell[] = Object.entries(x.d).map(([work_date, qty]) => ({ row_key: key, work_date, qty }))
  if (x.ant) own.push({ row_key: key, work_date: null, qty: x.ant })
  return [...rest, ...own]
}

export function useT2(data: TrackerV2Data, setData: (d: TrackerV2Data) => void): T2 {
  const cfg = data.tracker.config
  const today = azi()
  const start = cfg.start ?? today
  const model = useMemo(
    () => buildModel(cfg, data.segments, data.points, data.extras),
    [cfg, data.segments, data.points, data.extras]
  )
  const values = useMemo(() => valuesOf(data.cells), [data.cells])
  const tid = data.tracker.id

  const typeColor = (k: string) => cfg.types.find((t) => t.id === k)?.color ?? '#9C9E92'

  async function setCell(r: Row, date: string | null, n: number): Promise<string | null> {
    const bad = checkCell(values, r, date, n)
    if (bad) return bad
    const v2 = withCell(values, r.key, date, n)
    let next: TrackerV2Data = { ...data, cells: cellsWith(data, r.key, v2) }
    // căminele: starea din Hartă urmează celula
    if (r.point) {
      const st: Stare = isDoneRow(v2, r) ? 'done' : tot(v2, r.key) > 0 ? 'ip' : r.point.status === 'done' ? 'ns' : r.point.status
      if (st !== r.point.status) next = { ...next, points: next.points.map((p) => (p.id === r.point!.id ? { ...p, status: st } : p)) }
    }
    setData(next)
    try {
      await saveCell(tid, r.key, date, n)
      const np = next.points.find((p) => p.id === r.point?.id)
      if (r.point && np && np.status !== r.point.status) await savePointStatus(r.point.id, np.status)
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  async function toggleDone(r: Row) {
    if (isDoneRow(values, r)) {
      // „✓ Gata" apăsat din nou golește tot rândul, inclusiv „Executat anterior"
      setData({ ...data, cells: data.cells.filter((c) => c.row_key !== r.key) })
      try {
        await clearRow(tid, r.key)
      } catch (e) {
        setData(data)
        toast(`Nu s-a salvat: ${errMsg(e)}`)
      }
      return
    }
    const rest = (r.cant ?? 0) - tot(values, r.key)
    const azi0 = valOf(values, r.key).d[today] ?? 0
    const bad = await setCell(r, today, azi0 + rest)
    if (bad) toast(bad)
  }

  async function setPointState(r: Row, st: Stare) {
    const p = r.point!
    const cells = data.cells.filter((c) => c.row_key !== r.key)
    if (st === 'done') cells.push({ row_key: r.key, work_date: today, qty: 1 })
    setData({ ...data, cells, points: data.points.map((x) => (x.id === p.id ? { ...x, status: st } : x)) })
    try {
      await clearRow(tid, r.key)
      if (st === 'done') await saveCell(tid, r.key, today, 1)
      await savePointStatus(p.id, st)
    } catch (e) {
      setData(data)
      toast(`Nu s-a salvat: ${errMsg(e)}`)
    }
  }

  async function setLength(s: Segment, m: number): Promise<string | null> {
    if (!(m > 0) || m > 5000) return 'Scrie lungimea în metri, de exemplu 12,5.'
    m = Math.round(m * 100) / 100
    const vechi = Number(s.length_m) || 0
    if (m === vechi) return null
    const keys = new Set(stagesOf(cfg, s.kind).map((st) => wKey(s.code, st)))
    const changed = new Map<string, Cell[]>()
    for (const k of keys) {
      const own = data.cells.filter((c) => c.row_key === k)
      const fit = fitCells(own, vechi, m)
      if (fit !== own) changed.set(k, fit)
    }
    const cells = [...data.cells.filter((c) => !changed.has(c.row_key)), ...[...changed.values()].flat()]
    setData({ ...data, cells, segments: data.segments.map((x) => (x.code === s.code ? { ...x, length_m: m } : x)) })
    try {
      await saveSegLength(tid, s.code, m)
      for (const [k, list] of changed) {
        await clearRow(tid, k)
        for (const c of list) await saveCell(tid, k, c.work_date, c.qty)
      }
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  return {
    data,
    setData,
    setLength,
    model,
    values,
    today,
    start,
    typeColor,
    setCell,
    toggleDone,
    setPointState,
  }
}

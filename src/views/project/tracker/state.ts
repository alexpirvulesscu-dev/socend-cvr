// Starea comună a celor patru file ale trackerului v2: datele, modelul, valorile,
// planul și graficul, plus scrierile cu actualizare optimistă.
import { useMemo } from 'react'
import { toast } from '../../../components/Toast'
import { azi } from '../../../data/tracker'
import {
  clearRow,
  saveCell,
  savePlan,
  savePointStatus,
  type TrackerV2Data,
} from '../../../data/trackerV2'
import type { Stare } from '../../../domain/tracker'
import {
  buildModel,
  checkCell,
  isDoneRow,
  jobEnd,
  mondayOf,
  plansOf,
  schedule,
  tot,
  valOf,
  valuesOf,
  withCell,
  type Cell,
  type Model,
  type Plan,
  type PlanRow,
  type Row,
  type Span,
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
  /** lunea de la care se numără zilele lucrătoare */
  base: number
  plans: Map<string, Plan>
  sched: Map<string, Span>
  end: string | null
  typeColor: (kind: string) => string
  /** scrie o celulă; întoarce mesajul de eroare, dacă e unul */
  setCell: (r: Row, date: string | null, n: number) => Promise<string | null>
  /** „Bifează gata" / „✓ Gata" din panoul secțiunii */
  toggleDone: (r: Row) => Promise<void>
  /** comutatorul Neînceput / În lucru / Finalizat al unui cămin */
  setPointState: (r: Row, st: Stare) => Promise<void>
  setPlan: (key: string, p: Plan) => Promise<void>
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
  const base = mondayOf(start)
  const model = useMemo(
    () => buildModel(cfg, data.segments, data.points, data.extras),
    [cfg, data.segments, data.points, data.extras]
  )
  const values = useMemo(() => valuesOf(data.cells), [data.cells])
  const plans = useMemo(() => plansOf(values, model, data.plan), [values, model, data.plan])
  const sched = useMemo(() => schedule(values, model, plans, today, base), [values, model, plans, today, base])
  const end = useMemo(() => jobEnd(values, model, sched, base), [values, model, sched, base])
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

  async function setPlan(key: string, p: Plan) {
    const row: PlanRow = {
      row_key: key,
      people: p.people,
      days: p.days,
      start_date: p.start || null,
      after_key: p.after || null,
    }
    setData({ ...data, plan: [...data.plan.filter((x) => x.row_key !== key), row] })
    try {
      await savePlan(tid, row)
    } catch (e) {
      setData(data)
      toast(`Nu s-a salvat: ${errMsg(e)}`)
    }
  }

  return {
    data,
    setData,
    model,
    values,
    today,
    start,
    base,
    plans,
    sched,
    end,
    typeColor,
    setCell,
    toggleDone,
    setPointState,
    setPlan,
  }
}

// Starea comună a filelor trackerului „Poziții din ofertă": modelul și
// scrierile, cu actualizare optimistă (se vede imediat, revine dacă salvarea cade).
import { useMemo } from 'react'
import { azi } from '../../../data/tracker'
import { saveCell } from '../../../data/trackerV2'
import { platite, saveConfig, type FundatiiData } from '../../../data/fundatii'
import { checkCell, checkQty, hToggle, type PConfig, type PModel, type PZona } from '../../../domain/pozitii'
import { r3 } from '../../../domain/situatii'
import { valOf, valuesOf, type Cell } from '../../../domain/trackerV2'

export type PData = FundatiiData<PConfig>

export interface TP {
  data: PData
  setData: (d: PData) => void
  m: PModel
  today: string
  setCell: (key: string, date: string | null, n: number) => Promise<string | null>
  setQty: (id: string, n: number) => Promise<string | null>
  /** bifa unei faze pe o bucată de pe hartă (scrie și în tracker) */
  setPiece: (z: PZona, id: string) => Promise<string | null>
}

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

export function useTP(data: PData, setData: (d: PData) => void): TP {
  const today = azi()
  const v = useMemo(() => valuesOf(data.cells), [data.cells])
  const m: PModel = useMemo(
    () => ({ cfg: data.tracker.config, v, mas: data.mas, plati: data.plati, adit: platite(data.adit) }),
    [data.tracker.config, v, data.mas, data.plati, data.adit]
  )
  const tid = data.tracker.id

  async function setCell(key: string, date: string | null, raw: number) {
    const n = r3(raw)
    const x = valOf(v, key)
    const old = date ? (x.d[date] ?? 0) : x.ant
    const bad = checkCell(m, key, n, old)
    if (bad) return bad
    const rest = data.cells.filter((c) => !(c.row_key === key && c.work_date === date))
    const cells: Cell[] = n ? [...rest, { row_key: key, work_date: date, qty: n }] : rest
    setData({ ...data, cells })
    try {
      await saveCell(tid, key, date, n)
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  async function setQty(id: string, raw: number) {
    const n = r3(raw)
    const bad = checkQty(m, id, n)
    if (bad) return bad
    const cfg = data.tracker.config
    const config: PConfig = {
      ...cfg,
      capitole: cfg.capitole.map((c) => ({ ...c, linii: c.linii.map((l) => (l.id === id ? { ...l, cant: n } : l)) })),
    }
    setData({ ...data, tracker: { ...data.tracker, config } })
    try {
      await saveConfig(tid, config)
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  async function setPiece(z: PZona, id: string) {
    const w = hToggle(m, data.cells, z, id, today)
    let cells = data.cells
    for (const c of w) {
      cells = cells.filter((x) => !(x.row_key === c.row_key && x.work_date === c.work_date))
      if (c.qty) cells = [...cells, c]
    }
    setData({ ...data, cells })
    try {
      for (const c of w) await saveCell(tid, c.row_key, c.work_date, c.qty)
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  return { data, setData, m, today, setCell, setQty, setPiece }
}

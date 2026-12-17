// Starea comună a filelor trackerului „Fundații": modelul și scrierile, cu
// actualizare optimistă (se vede imediat, se întoarce dacă salvarea cade).
import { useMemo } from 'react'
import { azi } from '../../../data/tracker'
import { saveCell } from '../../../data/trackerV2'
import { platite, saveConfig, type FundatiiData } from '../../../data/fundatii'
import { checkCell, checkQty, type FModel } from '../../../domain/fundatii'
import { valOf, valuesOf, type Cell } from '../../../domain/trackerV2'

export interface TF {
  data: FundatiiData
  setData: (d: FundatiiData) => void
  m: FModel
  today: string
  /** scrie o celulă (date null = „Executat anterior"); întoarce mesajul de eroare */
  setCell: (key: string, date: string | null, n: number) => Promise<string | null>
  /** schimbă cantitatea din contract a unui tip */
  setQty: (tip: string, n: number) => Promise<string | null>
}

export const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

export function useTF(data: FundatiiData, setData: (d: FundatiiData) => void): TF {
  const today = azi()
  const v = useMemo(() => valuesOf(data.cells), [data.cells])
  const m: FModel = useMemo(
    () => ({ cfg: data.tracker.config, v, mas: data.mas, plati: data.plati, adit: platite(data.adit) }),
    [data.tracker.config, v, data.mas, data.plati, data.adit]
  )
  const tid = data.tracker.id

  async function setCell(key: string, date: string | null, n: number) {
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

  async function setQty(tip: string, n: number) {
    const bad = checkQty(m, tip, n)
    if (bad) return bad
    const config = { ...data.tracker.config, tipuri: data.tracker.config.tipuri.map((t) => (t.id === tip ? { ...t, buc: n } : t)) }
    setData({ ...data, tracker: { ...data.tracker, config } })
    try {
      await saveConfig(tid, config)
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  return { data, setData, m, today, setCell, setQty }
}

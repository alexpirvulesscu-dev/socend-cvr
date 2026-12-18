// Starea comună a filelor trackerului „Galerie": valorile și scrierile, cu
// actualizare optimistă (se vede imediat, revine dacă salvarea cade).
import { useMemo } from 'react'
import { azi } from '../../../data/tracker'
import { clearRow, saveCell } from '../../../data/trackerV2'
import { saveConfig } from '../../../data/fundatii'
import { addNote, deleteNote } from '../../../data/zone'
import type { GalerieData } from '../../../data/galerie'
import { gKey, mKey, tasks, type GConfig, type GSec, type GTask } from '../../../domain/galerie'
import { r2 } from '../../../domain/situatii'
import { valuesOf, type Cell, type Values } from '../../../domain/trackerV2'

export interface TG {
  data: GalerieData
  setData: (d: GalerieData) => void
  v: Values
  ts: GTask[]
  today: string
  setCell: (key: string, date: string | null, n: number) => Promise<string | null>
  setQty: (id: string, n: number) => Promise<string | null>
  /** harta: cât e făcut pe secțiune */
  setMq: (s: GSec, t: GTask, q: number) => Promise<string | null>
  /** harta: gata azi / nu e gata */
  setGata: (s: GSec, t: GTask, gata: boolean) => Promise<string | null>
  addNote: (sec: string, body: string) => Promise<string | null>
  delNote: (id: string) => Promise<string | null>
}

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

export function useTG(data: GalerieData, setData: (d: GalerieData) => void): TG {
  const today = azi()
  const v = useMemo(() => valuesOf(data.cells), [data.cells])
  const ts = useMemo(() => tasks(data.tracker.config, data.adit), [data.tracker.config, data.adit])
  const tid = data.tracker.id

  async function run(next: GalerieData, save: () => Promise<void>): Promise<string | null> {
    setData(next)
    try {
      await save()
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  /** Pune (sau scoate, la 0) o celulă. */
  function put(key: string, date: string | null, n: number) {
    const rest = data.cells.filter((c) => !(c.row_key === key && c.work_date === date))
    const cells: Cell[] = n ? [...rest, { row_key: key, work_date: date, qty: n }] : rest
    return run({ ...data, cells }, () => saveCell(tid, key, date, n))
  }

  return {
    data,
    setData,
    v,
    ts,
    today,
    setCell(key, date, raw) {
      const n = r2(raw)
      if (!(n >= 0)) return Promise.resolve('Scrie un număr, de exemplu 2,5.')
      return put(key, date, n)
    },
    setQty(id, raw) {
      const n = r2(raw)
      if (!(n > 0)) return Promise.resolve('Cantitatea trebuie să fie mai mare decât 0.')
      const cfg = data.tracker.config
      const config: GConfig = { ...cfg, linii: cfg.linii.map((l) => (l.id === id ? { ...l, q: n } : l)) }
      return run({ ...data, tracker: { ...data.tracker, config } }, () => saveConfig(tid, config))
    },
    setMq(s, t, raw) {
      const n = r2(raw)
      if (!(n >= 0)) return Promise.resolve('Scrie un număr, de exemplu 2,5.')
      return put(mKey(s.id, t.key), null, n)
    },
    setGata(s, t, gata) {
      const key = gKey(s.id, t.key)
      const rest = data.cells.filter((c) => c.row_key !== key)
      const cells: Cell[] = gata ? [...rest, { row_key: key, work_date: today, qty: 1 }] : rest
      return run({ ...data, cells }, async () => {
        await clearRow(tid, key)
        if (gata) await saveCell(tid, key, today, 1)
      })
    },
    async addNote(sec, body) {
      const text = body.trim().slice(0, 400)
      if (!text) return null
      try {
        const n = await addNote(tid, sec, text)
        setData({ ...data, notes: [...data.notes, n] })
        return null
      } catch (e) {
        return `Nu s-a salvat: ${errMsg(e)}`
      }
    },
    delNote: (id) => run({ ...data, notes: data.notes.filter((n) => n.id !== id) }, () => deleteNote(id)),
  }
}

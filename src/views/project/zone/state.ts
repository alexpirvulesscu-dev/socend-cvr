// Starea comună a filelor trackerului „Zone": modelul și scrierile, cu
// actualizare optimistă (se vede imediat, revine dacă salvarea cade).
import { useMemo } from 'react'
import { azi } from '../../../data/tracker'
import { clearRow, saveCell } from '../../../data/trackerV2'
import { addItem, addNote, deleteItem, deleteNote, saveItem, updateNote, type ZoneData } from '../../../data/zone'
import { r2 } from '../../../domain/situatii'
import { tot, valOf, valuesOf, type Cell, type Values } from '../../../domain/trackerV2'
import { mKey, zKey, type ZItem } from '../../../domain/zone'

export interface TZ {
  data: ZoneData
  setData: (d: ZoneData) => void
  v: Values
  today: string
  /** grila: z|cod (0 sau 1, o singură zi) și x|id (lucrări adiționale) */
  setCell: (key: string, date: string | null, n: number) => Promise<string | null>
  /** bifa de pe hartă: gata azi / nu e gata */
  setDone: (it: ZItem, done: boolean) => Promise<string | null>
  setStatus: (it: ZItem, st: 'ns' | 'ip' | 'done') => Promise<string | null>
  setExtra: (it: ZItem, extra: boolean) => Promise<string | null>
  add: (area: string, name: string) => Promise<string | null>
  del: (it: ZItem) => Promise<string | null>
  setMeas: (seg: string, m: number | null) => Promise<string | null>
  saveNote: (area: string, body: string) => Promise<string | null>
}

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

export function useTZ(data: ZoneData, setData: (d: ZoneData) => void): TZ {
  const today = azi()
  const v = useMemo(() => valuesOf(data.cells), [data.cells])
  const tid = data.tracker.id

  /** Scrie optimist: arată `next`, rulează `save`, revine la eroare. */
  async function run(next: ZoneData, save: () => Promise<void>): Promise<string | null> {
    setData(next)
    try {
      await save()
      return null
    } catch (e) {
      setData(data)
      return `Nu s-a salvat: ${errMsg(e)}`
    }
  }

  const withoutRow = (key: string) => data.cells.filter((c) => c.row_key !== key)

  /** Lucrarea gata într-o zi (null = anterior) sau nu (undefined). */
  function markDone(it: ZItem, date: string | null | undefined) {
    const key = zKey(it.code)
    const cells: Cell[] = date === undefined ? withoutRow(key) : [...withoutRow(key), { row_key: key, work_date: date, qty: 1 }]
    const status: ZItem['status'] = date === undefined ? 'ns' : 'done'
    const items = data.items.map((x) => (x.id === it.id ? { ...x, status } : x))
    return run({ ...data, cells, items }, async () => {
      await clearRow(tid, key)
      if (date !== undefined) await saveCell(tid, key, date, 1)
      if (it.status !== status) await saveItem(it.id, { status })
    })
  }

  async function setCell(key: string, date: string | null, n: number) {
    if (key.startsWith('x|')) {
      const a = data.adit.find((x) => `x|${x.id}` === key)
      const x = valOf(v, key)
      const old = date ? (x.d[date] ?? 0) : x.ant
      if (!(n >= 0)) return 'Scrie un număr, de exemplu 2.'
      const total = r2(tot(v, key) - old + n)
      if (a && total > a.cant) return `${a.label}: cantitatea este ${a.cant.toLocaleString('ro-RO')} ${a.um}. Cu această valoare ar fi ${total.toLocaleString('ro-RO')}.`
      const rest = data.cells.filter((c) => !(c.row_key === key && c.work_date === date))
      return run({ ...data, cells: n ? [...rest, { row_key: key, work_date: date, qty: n }] : rest }, () => saveCell(tid, key, date, n))
    }
    if (n !== 0 && n !== 1) return 'Scrie 1 în ziua în care lucrarea s-a terminat.'
    const it = data.items.find((x) => zKey(x.code) === key)
    if (!it) return null
    if (n === 1) return markDone(it, date)
    // 0 șterge doar dacă ziua ștearsă e cea a lucrării
    const x = valOf(v, key)
    const here = date ? x.d[date] : x.ant
    return here ? markDone(it, undefined) : null
  }

  return {
    data,
    setData,
    v,
    today,
    setCell,
    setDone: (it, done) => markDone(it, done ? today : undefined),
    async setStatus(it, st) {
      if (st === 'done') return markDone(it, today)
      if (tot(v, zKey(it.code)) > 0) {
        const r = await markDone(it, undefined)
        if (r || st === 'ns') return r
      }
      const items = data.items.map((x) => (x.id === it.id ? { ...x, status: st } : x))
      return run({ ...data, items, cells: withoutRow(zKey(it.code)) }, () => saveItem(it.id, { status: st }))
    },
    setExtra: (it, extra) =>
      run({ ...data, items: data.items.map((x) => (x.id === it.id ? { ...x, extra } : x)) }, () => saveItem(it.id, { extra })),
    async add(area, name) {
      const list = data.items.filter((x) => x.area === area)
      const sort = list.reduce((m, x) => Math.max(m, x.sort_order), 0) + 1
      try {
        const it = await addItem(tid, { code: `${area}-x${Date.now().toString(36)}`, name, area, sort_order: sort })
        setData({ ...data, items: [...data.items, it] })
        return null
      } catch (e) {
        return `Nu s-a salvat: ${errMsg(e)}`
      }
    },
    del: (it) =>
      run({ ...data, items: data.items.filter((x) => x.id !== it.id), cells: withoutRow(zKey(it.code)) }, async () => {
        await clearRow(tid, zKey(it.code))
        await deleteItem(it.id)
      }),
    setMeas(seg, m) {
      const key = mKey(seg)
      const cells = m === null ? withoutRow(key) : [...withoutRow(key), { row_key: key, work_date: null, qty: m }]
      return run({ ...data, cells }, () => saveCell(tid, key, null, m ?? 0))
    },
    async saveNote(area, body) {
      const old = [...data.notes].reverse().find((n) => n.segment_code === area)
      const text = body.trim().slice(0, 2000)
      try {
        if (!text) {
          if (old) await deleteNote(old.id)
          setData({ ...data, notes: data.notes.filter((n) => n.segment_code !== area) })
        } else if (old) {
          const n = await updateNote(old.id, text)
          setData({ ...data, notes: data.notes.map((x) => (x.id === n.id ? n : x)) })
        } else {
          const n = await addNote(tid, area, text)
          setData({ ...data, notes: [...data.notes, n] })
        }
        return null
      } catch (e) {
        return `Nu s-a salvat: ${errMsg(e)}`
      }
    },
  }
}

import { describe, expect, it } from 'vitest'
import type { Segment, TrackerConfig } from './tracker'
import {
  buildModel,
  fitCells,
  checkCell,
  critical,
  groupSt,
  isDoneRow,
  jobEnd,
  mondayOf,
  plansOf,
  progress,
  rowSt,
  schedule,
  segPct,
  valuesOf,
  withCell,
  wKey,
  workdays,
  type Cell,
  type ExtraRow,
  type PointV2,
} from './trackerV2'

const cfg: TrackerConfig = {
  types: [
    { id: 'verde', label: 'Spațiu verde', short: 'spațiu verde', color: '#34C759' },
    { id: 'console', label: 'Console', short: 'console', color: '#FF9500' },
  ],
  stages: [
    { id: 'sapat', label: 'Săpătură' },
    { id: 'teava', label: 'Montaj țeavă' },
    { id: 'console', label: 'Montaj console' },
  ],
  stagesByType: { verde: ['sapat', 'teava'], console: ['console'] },
}

const seg = (code: string, a: number, len: number, kind: string, i: number): Segment => ({
  code,
  from_pt: `VJ${a}`,
  to_pt: `VJ${a + 1}`,
  part: 0,
  parts: 1,
  length_m: len,
  kind,
  sort_order: i,
})
const SEGS = [seg('s1', 1, 10, 'verde', 1), seg('s2', 2, 20, 'console', 2)]
const PTS: PointV2[] = [
  { id: 'a', code: 'c1', name: 'Cămin 1', location: null, at_pt: 'VJ1', status: 'ip', note: null, sort_order: 1, updated_at: '' },
]
const EXTRA: ExtraRow[] = [{ id: 'e1', grp: 'sud', label: 'Echipa 1', um: 'buc', cant: null, custom: false, sort_order: 1 }]
const m = buildModel(cfg, SEGS, PTS, EXTRA)

describe('modelul grilei', () => {
  it('un rând pe lucrare și secțiune, cantitatea = lungimea', () => {
    expect(m.tasks.map((r) => r.key)).toEqual([wKey('s1', 'sapat'), wKey('s1', 'teava'), wKey('s2', 'console'), 'p|c1'])
    expect(m.byKey.get(wKey('s1', 'teava'))!.cant).toBe(10)
    expect(m.groups.map((g) => g.name)).toEqual(['VJ1-VJ2', 'VJ2-VJ3', 'Cămine și lucrări separate', 'Sudură țeavă PEHD', 'Lucrări adiționale'])
  })

  it('gata, în lucru, neînceput; secțiunea și procentul ei', () => {
    const cells: Cell[] = [
      { row_key: wKey('s1', 'sapat'), work_date: '2026-11-02', qty: 10 },
      { row_key: wKey('s1', 'teava'), work_date: null, qty: 4 },
    ]
    const v = valuesOf(cells)
    const r = (k: string) => m.byKey.get(k)!
    expect(rowSt(v, r(wKey('s1', 'sapat')))).toBe('done')
    expect(rowSt(v, r(wKey('s1', 'teava')))).toBe('ip')
    expect(rowSt(v, r(wKey('s2', 'console')))).toBe('ns')
    expect(rowSt(v, r('p|c1'))).toBe('ip') // steagul din Hartă
    expect(groupSt(v, m.groups[0])).toBe('ip')
    expect(segPct(v, m.groups[0])).toBeCloseTo(14 / 20)
  })

  it('progresul se numără: lucrări gata / toate, fără sudură', () => {
    const v = valuesOf([
      { row_key: wKey('s1', 'sapat'), work_date: '2026-11-02', qty: 10 },
      { row_key: 'x|e1', work_date: '2026-11-02', qty: 3 },
    ])
    expect(progress(v, m)).toEqual({ done: 1, n: 4, pct: 0.25 })
    expect(isDoneRow(v, m.byKey.get('x|e1')!)).toBe(false)
  })
})

describe('celulele', () => {
  const v = valuesOf([{ row_key: wKey('s1', 'sapat'), work_date: '2026-11-02', qty: 6 }])
  const r = m.byKey.get(wKey('s1', 'sapat'))!

  it('totalul nu trece de cantitate', () => {
    expect(checkCell(v, r, '2026-11-03', 4)).toBeNull()
    expect(checkCell(v, r, '2026-11-03', 5)).toBe('VJ1-VJ2 · Săpătură: cantitatea este 10 ml. Cu această valoare ar fi 11.')
    // rescrierea aceleiași zile înlocuiește, nu adună
    expect(checkCell(v, r, '2026-11-02', 10)).toBeNull()
  })

  it('căminele primesc doar 1', () => {
    expect(checkCell(v, m.byKey.get('p|c1')!, '2026-11-03', 2)).toBe('Scrie 1 în ziua în care lucrarea s-a terminat.')
  })

  it('rândurile fără cantitate primesc orice număr', () => {
    expect(checkCell(v, m.byKey.get('x|e1')!, '2026-11-03', 99)).toBeNull()
  })

  it('0 golește celula, fără să atingă intrarea', () => {
    const w = withCell(v, r.key, '2026-11-02', 0)
    expect(w.get(r.key)!.d).toEqual({})
    expect(v.get(r.key)!.d).toEqual({ '2026-11-02': 6 })
  })
})

describe('graficul de execuție', () => {
  const base = mondayOf('2026-10-12')
  const { toIdx, idxMs } = workdays(base)

  it('sare peste sâmbătă și duminică', () => {
    expect(toIdx('2026-10-16')).toBe(4) // vineri
    expect(toIdx('2026-10-19')).toBe(5) // lunea următoare
    expect(new Date(idxMs(5)).toISOString().slice(0, 10)).toBe('2026-10-19')
  })

  it('lucrările se înșiră; după una gata, următoarea pornește azi', () => {
    const v = valuesOf([{ row_key: wKey('s1', 'sapat'), work_date: '2026-11-02', qty: 10 }])
    const plans = plansOf(v, m, [])
    const sch = schedule(v, m, plans, '2026-12-08', base)
    const t = toIdx('2026-12-08')
    expect(sch.get(wKey('s1', 'teava'))).toEqual({ s: t, e: t + 1 })
    expect(sch.get(wKey('s2', 'console'))).toEqual({ s: t + 1, e: t + 2 })
    expect(jobEnd(v, m, sch, base)).toBe('2026-12-09')
  })

  it('drumul critic numără golurile', () => {
    const v = valuesOf([])
    const plans = plansOf(v, m, [
      { row_key: wKey('s2', 'console'), people: 2, days: 1, start_date: '2026-12-14', after_key: null },
    ])
    const sch = schedule(v, m, plans, '2026-12-08', base)
    const cr = critical(v, m, sch)!
    expect(cr.gaps.length).toBe(1)
    expect(cr.gapDays).toBe(2) // joi și vineri, între 10.12 și 14.12
  })
})

describe('fitCells (lungimea unei secțiuni se schimbă)', () => {
  const c = (work_date: string | null, qty: number) => ({ row_key: 'w|s1|teava', work_date, qty })
  it('nemăsurată și gata: ia noua lungime', () => {
    expect(fitCells([c(null, 1)], 0, 12.5)).toEqual([c(null, 12.5)])
  })
  it('gata rămâne gata, pe zile', () => {
    const out = fitCells([c('2026-12-01', 6), c('2026-12-02', 4)], 10, 15)
    expect(out.reduce((a, x) => a + x.qty, 0)).toBe(15)
  })
  it('în lucru: metrii rămân, ce trece de lungime se taie', () => {
    const own = [c('2026-12-01', 5)]
    expect(fitCells(own, 10, 20)).toBe(own)
    expect(fitCells([c('2026-12-01', 8)], 10, 6)).toEqual([c('2026-12-01', 6)])
  })
})

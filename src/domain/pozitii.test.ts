import { describe, expect, it } from 'vitest'
import cfgJson from './__fixtures__/r09.json'
import { valuesOf, type Cell } from './trackerV2'
import { bani, propunere } from './situatii'
import { checkCell, checkQty, progCap, progres, sitOf, terminate, type PConfig, type PModel } from './pozitii'

const model = (cells: Cell[] = []): PModel => ({
  cfg: structuredClone(cfgJson) as unknown as PConfig,
  v: valuesOf(cells),
  mas: [],
  plati: [],
  adit: [],
})

describe('tracker poziții · R09-R18 BESS Potlogi', () => {
  it('13 poziții în 4 capitole, contractele din ofertă', () => {
    const m = model()
    const b = bani(sitOf(m))
    expect(m.cfg.capitole.flatMap((c) => c.linii)).toHaveLength(13)
    expect(b.client.contract).toBe(213797.92)
    expect(b.sub.contract).toBe(92209.26)
    expect(b.marja).toBe(121588.66)
    expect(progres(m)).toBe(0)
  })

  it('progresul se numără: media pozițiilor, nu banii', () => {
    // betonul de egalizare C2 gata (14 mc), jumătate din cofrajul C2
    const m = model([
      { row_key: 'l|C2L1', work_date: null, qty: 14 },
      { row_key: 'l|C2L2', work_date: '2026-12-02', qty: 153.211 },
    ])
    expect(terminate(m)).toBe(1)
    expect(progCap(m, m.cfg.capitole[0])).toBeCloseTo((1 + 0.5) / 4, 6)
    expect(progres(m)).toBeCloseTo(1.5 / 13, 6)
  })

  it('propunerea = executat la zi, cu prețul fiecărei părți', () => {
    const m = model([{ row_key: 'l|C4L3', work_date: '2026-12-03', qty: 1.2 }])
    const s = sitOf(m)
    expect(propunere(s, 'client', '2026-12-02').lines).toEqual({})
    expect(propunere(s, 'client', '2026-12-03').lines).toEqual({ 'C4L3': 1.2 })
    expect(bani(s).client.executat).toBe(309.83)
    expect(bani(s).sub.executat).toBe(84)
  })

  it('nu trece de cantitate, iar cantitatea nu coboară sub executat', () => {
    const m = model([{ row_key: 'l|C4L3', work_date: '2026-12-03', qty: 1 }])
    expect(checkCell(m, 'l|C4L3', 0.3, 0)).toMatch(/1,2 mc/)
    expect(checkCell(m, 'l|C4L3', 0.2, 0)).toBeNull()
    expect(checkQty(m, 'C4L3', 0.9)).toMatch(/sub 1/)
    expect(checkQty(m, 'C4L3', 1.5)).toBeNull()
  })
})

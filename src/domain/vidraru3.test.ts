import { describe, expect, it } from 'vitest'
import fx from './__fixtures__/vidraru3.json'
import { valuesOf, type Cell } from './trackerV2'
import { bani, propunere, type Measurement } from './situatii'
import { done, hBucati, hStare, hToggle, progres, sitOf, terminate, type PConfig, type PModel } from './pozitii'

type Fx = { config: unknown; cells: Cell[]; mas: Omit<Measurement, 'id' | 'adit' | 'manual'>[] }
const model = (f: Fx, cells = f.cells): PModel => ({
  cfg: f.config as PConfig,
  v: valuesOf(cells),
  mas: f.mas.map((x) => ({ ...x, id: `m${x.nr}`, adit: {}, manual: false })),
  plati: [],
  adit: [],
})
const gf2 = model(fx.gf2 as Fx)
const priza = model(fx.priza as Fx)
const drenaj = model(fx.drenaj as Fx)
const zona = (m: PModel, id: string) => m.cfg.harta!.zone.find((z) => z.id === id)!

describe('CHE Vidraru · trackere pe pozițiile ofertei', () => {
  it('contractele ca în oferte, fără subcontractor', () => {
    expect(bani(sitOf(gf2)).client.contract).toBe(17027.47)
    expect(bani(sitOf(priza)).client.contract).toBe(64213.75)
    expect(bani(sitOf(drenaj)).client.contract).toBe(35951.99)
    expect(bani(sitOf(priza)).sub.contract).toBe(0)
  })

  it('măsurat ca în fișiere: GF2 15.184,34 · Priză 56.229,67, în mp', () => {
    expect(bani(sitOf(gf2)).client.masurat).toBe(15184.34)
    const s = sitOf(priza)
    expect(bani(s).client.masurat).toBe(56229.67)
    const l = s.lines.find((x) => x.id === 'C1L1')!
    expect([l.um, l.cant, l.pret.client]).toEqual(['mp', 29.76, 208.73])
  })

  it('ce mai e de măsurat: vopsirea, singura care lipsește', () => {
    expect(propunere(sitOf(gf2), 'client', '2026-12-18').lines).toEqual({})
    expect(terminate(gf2)).toBe(8)
    expect(terminate(priza)).toBe(17)
    expect(progres(drenaj)).toBe(1)
  })

  it('harta: zonele citesc trackerul, bucățile citesc bifele', () => {
    expect(hStare(gf2, zona(gf2, 'Z1'))).toBe('lucru')
    expect(hStare(gf2, zona(gf2, 'Z2'))).toBe('gata')
    expect(hStare(priza, zona(priza, 'PF1'))).toBe('lucru')
    expect(hStare(priza, zona(priza, 'SP2'))).toBe('gata')
    expect(hBucati(drenaj, zona(drenaj, 'Z3'))).toEqual({ gata: 24, incepute: 24 })
  })

  it('bifa pe bucată adaugă 1 azi, scoaterea ei scade din ultima zi', () => {
    const z = zona(priza, 'PP1')
    const w = hToggle(priza, (fx.priza as Fx).cells, z, 'C2L4', '2026-12-18')
    expect(w).toEqual([
      { row_key: 'h|PP1|C2L4', work_date: null, qty: 1 },
      { row_key: 'l|C2L4', work_date: '2026-12-18', qty: 1 },
    ])
    const cells = [...(fx.priza as Fx).cells, ...w]
    const m2 = model(fx.priza as Fx, cells)
    expect(done(m2, 'C2L4')).toBe(1)
    expect(hToggle(m2, cells, z, 'C2L4', '2026-12-19')).toEqual([
      { row_key: 'h|PP1|C2L4', work_date: null, qty: 0 },
      { row_key: 'l|C2L4', work_date: '2026-12-18', qty: 0 },
    ])
    // fără zile în tracker: scade din „Executat anterior"
    expect(hToggle(priza, (fx.priza as Fx).cells, zona(priza, 'PF1'), 'C1L1', '2026-12-18')).toEqual([
      { row_key: 'h|PF1|C1L1', work_date: null, qty: 0 },
      { row_key: 'l|C1L1', work_date: null, qty: 1 },
    ])
  })
})

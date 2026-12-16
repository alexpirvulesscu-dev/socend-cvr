import { describe, expect, it } from 'vitest'
import fx from './__fixtures__/potlogi.json'
import { valuesOf, withCell } from './trackerV2'
import {
  checkCell,
  checkQty,
  cifreComune,
  progresTip,
  propunere,
  type FConfig,
  type FModel,
  type Measurement,
} from './fundatii'

const model = (): FModel => ({
  cfg: structuredClone(fx.cfg) as unknown as FConfig,
  v: valuesOf(fx.cells),
  mas: fx.mas as unknown as Measurement[],
  plati: [],
  adit: [],
})

describe('tracker fundații · cifrele de control Potlogi (07.12.2026)', () => {
  const c = cifreComune(model())
  it('progres 96 din 147', () => {
    expect(c.pasi).toBe(96)
    expect(c.pasiTotal).toBe(147)
    expect(Math.round(c.progres * 100)).toBe(65)
  })
  it('fundații complete 8 din 31', () => {
    expect(c.fundatiiComplete).toBe(8)
    expect(c.fundatiiTotal).toBe(31)
  })
  it('beneficiar ADC', () => {
    expect(c.client).toEqual({ contract: 128000, executat: 32000, masurat: 32000, ramasDeMasurat: 96000 })
  })
  it('subcontractor Rofcons', () => {
    expect(c.sub).toEqual({ contract: 57600, executat: 29700, masurat: 28800, platit: 0, retineri: 0, restDePlata: 28800 })
  })
  it('marja 70.400', () => expect(c.marja).toBe(70400))
  it('progres pe tip', () => {
    const m = model()
    expect(progresTip(m, 'F1')).toBe(0.5)
    expect(progresTip(m, 'PT')).toBe(1)
    expect(progresTip(m, 'CCTV')).toBe(1)
  })
})

describe('reguli', () => {
  it('cuzineții nu trec de tălpi', () => {
    const m = model()
    expect(checkCell(m, 'f|F1|cuzinet', 4, 0)).toMatch(/doar 3 tălpi/)
    expect(checkCell(m, 'f|F1|cuzinet', 3, 0)).toBeNull()
  })
  it('nu peste numărul de fundații, doar bucăți întregi', () => {
    const m = model()
    expect(checkCell(m, 'f|F1|piese', 7, 0)).toMatch(/doar 6 fundații/)
    expect(checkCell(m, 'f|F1|piese', 1.5, 0)).toMatch(/întregi/)
  })
  it('tălpile nu scad sub cuzineți', () => {
    const m = model()
    m.v = withCell(m.v, 'f|F1|cuzinet', '2026-12-01', 3)
    expect(checkCell(m, 'f|F1|talpa', 0, 3)).toMatch(/3 cuzineți/)
  })
  it('cantitatea nu coboară sub executat sau măsurat', () => {
    const m = model()
    expect(checkQty(m, 'CCTV', 2)).toMatch(/sub 3/)
    expect(checkQty(m, 'F1', 6)).toBeNull()
  })
  it('propunerea subcontractorului = executat - măsurat; negativ = regularizare', () => {
    const m = model()
    const p = propunere(m, 'sub', '2026-12-07')
    // F1: 3 tălpi = 1,5 executat, 3 măsurat → -1,5
    expect(p.lines.F1).toBe(-1.5)
    expect(p.lines.F5).toBe(1.5)
    expect(propunere(m, 'client', '2026-12-07').lines).toEqual({})
  })
})

describe('situațiile comune dau aceleași cifre ca trackerul de fundații', () => {
  it('bani, propunere și valoarea fiecărei măsurători', async () => {
    const S = await import('./situatii')
    const F = await import('./fundatii')
    const m = model()
    const s = F.sitOf(m)
    const b = S.bani(s)
    const c = cifreComune(m)
    expect(b.client).toEqual(c.client)
    expect(b.sub).toEqual(c.sub)
    expect(b.marja).toBe(c.marja)
    for (const side of ['client', 'sub'] as const) {
      expect(S.propunere(s, side, '2026-12-07')).toEqual(propunere(m, side, '2026-12-07'))
      for (const x of F.masOf(m, side)) expect(S.valMas(s, side, x)).toBe(F.valMas(m, side, x))
    }
  })
})

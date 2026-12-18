import { describe, expect, it } from 'vitest'
import fx from './__fixtures__/vidraru.json'
import { valuesOf, tot, type Cell } from './trackerV2'
import { bani, linesOf, propunere, type Adit, type Measurement, type Payment } from './situatii'
import { counted, sitOf, isGridKey, mapTot, mq, over, progres, secs, secSt, secTasks, tasks, type GConfig } from './galerie'

const cfg = fx.config as unknown as GConfig
const RSOL: Adit = { id: 'f7000000-0000-4000-8000-000000000001', label: 'Reparații conform soluției șorț colector', um: 'buc', cant: 0, pu: 0, section: 'X', plain: true }
const ts = tasks(cfg, [RSOL])
const v = valuesOf(fx.cells as Cell[])

describe('tracker galerie · CHE Vidraru', () => {
  it('24 de lucrări din ofertă + rândul adăugat, în capitolul lui', () => {
    expect(ts).toHaveLength(25)
    expect(counted(ts)).toHaveLength(24)
    expect(ts[ts.length - 1].key).toBe(`x|${RSOL.id}`)
    expect(secs(cfg)).toHaveLength(28)
    expect(secs(cfg)[26].sub).toBe('tunel orizontal')
  })

  it('progresul ca în fișier: 46%, 11 din 24, 4 peste ofertă', () => {
    const p = progres(v, ts)
    expect([p.d, p.n]).toEqual([11, 24])
    expect(Math.round(p.p * 100)).toBe(46)
    expect(ts.filter((t) => over(v, t)).map((t) => t.key)).toEqual(['l|rsp', 'l|fus', 'l|segr', 'l|placi'])
    expect(tot(v, 'l|placi')).toBe(1196)
    expect(tot(v, `x|${RSOL.id}`)).toBe(15)
  })

  it('harta: lucrările din tunel gata, 20 în lucru, cheile hărții nu intră în grilă', () => {
    const ss = secs(cfg)
    expect(secTasks(ts, ss[26])).toHaveLength(ts.filter((t) => t.unde === 'all').length + 6)
    expect(secTasks(ts, ss[20]).some((t) => t.key === 'l|crap')).toBe(true)
    expect(['l|x1', 'l|x2', 'l|x3'].map((k) => mq(v, ss[26], ts.find((t) => t.key === k)!).done)).toEqual(['2026-12-18', '2026-12-18', '2026-12-18'])
    expect(secSt(v, ts, ss[20])).toBe('ip')
    expect(secSt(v, ts, ss[5])).toBe('ns')
    expect(mq(v, ss[20], ts.find((t) => t.key === 'l|crap')!)).toEqual({ q: 6, done: '2026-10-02' })
    expect(mapTot(v, ts.find((t) => t.key === 'l|placi')!, ss)).toBe(192)
    expect(isGridKey('m|o8|l|fus')).toBe(false)
    expect(isGridKey('l|fus')).toBe(true)
  })
})

const M = (party: 'client' | 'sub', nr: number, lines: Record<string, number>): Measurement => ({
  id: `${party}${nr}`, party, nr, date_from: '2026-08-10', date_to: '2026-12-18', lines, adit: {}, manual: true,
})

describe('situații galerie · CHE Vidraru', () => {
  const mas = [
    M('client', 1, { cIA: 12, cIVA: 1140.16 }),
    M('sub', 1, { sIA: 10, sIB: 20 }),
    M('sub', 2, { sIB: -2 }),
  ]
  const plati: Payment[] = [
    { id: 'p1', kind: 'plata', reason: null, pay_date: '2026-08-24', amount: 8300, note: null },
    { id: 'r1', kind: 'retinere', reason: 'Salarii', pay_date: '2026-08-31', amount: 1000, note: null },
  ]
  const s = sitOf(cfg, v, [], mas, plati)

  it('beneficiarul și subcontractorul au liste și contracte separate', () => {
    expect(linesOf(s, 'client')).toHaveLength(34)
    expect(linesOf(s, 'sub')).toHaveLength(26)
    const b = bani(s)
    expect(b.client.contract).toBe(753812.17)
    expect(b.sub.contract).toBe(177660.75)
  })

  it('măsurat, plătit, rest de plată', () => {
    const b = bani(s)
    expect(b.client.masurat).toBe(Math.round((76000.08 + (1140.16 * 13828.32) / 840) * 100) / 100)
    expect(b.sub.masurat).toBe(Math.round((21226.3 * 10) / 12 * 100) / 100 + 18553.2)
    expect(b.sub.restDePlata).toBe(Math.round((b.sub.masurat - 9300) * 100) / 100)
  })

  it('propunerea ia executatul din tracker; liniile fără lucrare rămân de mână', () => {
    const p = propunere(s, 'sub', '2026-12-18')
    expect(p.lines.sIA).toBe(2)
    expect(p.lines.sIVA2).toBe(1196)
    expect(propunere(s, 'client', '2026-12-18').lines.cIVA).toBeUndefined()
  })
})

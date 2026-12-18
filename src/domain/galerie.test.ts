import { describe, expect, it } from 'vitest'
import fx from './__fixtures__/vidraru.json'
import { valuesOf, tot, type Cell } from './trackerV2'
import type { Adit } from './situatii'
import { counted, isGridKey, mapTot, mq, over, progres, secs, secSt, secTasks, tasks, type GConfig } from './galerie'

const cfg = fx.config as unknown as GConfig
const RSOL: Adit = { id: 'f7000000-0000-4000-8000-000000000001', label: 'Reparații conform soluției șorț colector', um: 'buc', cant: 0, pu: 0, section: 'I', plain: true }
const ts = tasks(cfg, [RSOL])
const v = valuesOf(fx.cells as Cell[])

describe('tracker galerie · CHE Vidraru', () => {
  it('24 de lucrări din ofertă + rândul adăugat, în capitolul lui', () => {
    expect(ts).toHaveLength(25)
    expect(counted(ts)).toHaveLength(24)
    expect(ts[3].key).toBe(`x|${RSOL.id}`)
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

  it('harta: secțiunea 26 gata, 22 în lucru, cheile hărții nu intră în grilă', () => {
    const ss = secs(cfg)
    expect(secTasks(ts, ss[26])).toHaveLength(ts.filter((t) => t.unde === 'all').length + 6)
    expect(secSt(v, ts, ss[26], 'X')).toBe('done')
    expect(secSt(v, ts, ss[22])).toBe('ip')
    expect(secSt(v, ts, ss[5])).toBe('ns')
    expect(mq(v, ss[22], ts.find((t) => t.key === 'l|crap')!)).toEqual({ q: 6, done: '2026-10-02' })
    expect(mapTot(v, ts.find((t) => t.key === 'l|placi')!, ss)).toBe(192)
    expect(isGridKey('m|o8|l|fus')).toBe(false)
    expect(isGridKey('l|fus')).toBe(true)
  })
})

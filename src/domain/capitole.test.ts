import { describe, expect, it } from 'vitest'
import { peCapitole, titluCap, type SitCap } from './situatii'

describe('peCapitole', () => {
  it('ține ordinea din tracker și adună liniile aceluiași capitol', () => {
    const I = { nr: 'I', nume: 'Rosturi de lucru' }
    const II = { nr: 'II', nume: 'Fisuri și crăpături' }
    const g = peCapitole([{ id: 'a', cap: I }, { id: 'b', cap: II }, { id: 'c', cap: I }])
    expect(g.map((x) => x.rows.map((r) => r.id))).toEqual([['a', 'c'], ['b']])
    expect(titluCap(g[0].cap!)).toBe('I. Rosturi de lucru')
  })
  it('fără capitole rămâne un singur grup', () => {
    const rows: { id: string; cap?: SitCap }[] = [{ id: 'F1' }, { id: 'F2' }]
    const g = peCapitole(rows)
    expect(g).toHaveLength(1)
    expect(g[0].cap).toBeUndefined()
  })
})

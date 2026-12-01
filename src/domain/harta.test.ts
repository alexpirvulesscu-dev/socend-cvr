import { describe, expect, it } from 'vitest'
import { areaItems, areaStatus, nearZone, progress, type HartaItem } from './harta'

const it_ = (code: string, area: string, status: HartaItem['status'], sort_order = 0): HartaItem => ({
  id: code,
  area,
  code,
  label: code,
  sort_order,
  status,
  done_on: null,
  extra: false,
})

describe('tracker pe hartă', () => {
  it('zona fără lucrări nu are stare', () => {
    expect(areaStatus([])).toBe('none')
  })

  it('zona e gata doar când toate lucrările sunt gata', () => {
    expect(areaStatus([it_('a', 'z', 'done'), it_('b', 'z', 'done')])).toBe('done')
    expect(areaStatus([it_('a', 'z', 'done'), it_('b', 'z', 'ns')])).toBe('ip')
    expect(areaStatus([it_('a', 'z', 'ip'), it_('b', 'z', 'ns')])).toBe('ip')
    expect(areaStatus([it_('a', 'z', 'ns'), it_('b', 'z', 'ns')])).toBe('ns')
  })

  it('lucrările unei zone vin în ordinea lor', () => {
    const list = [it_('b', 'z', 'ns', 2), it_('x', 'alta', 'ns', 1), it_('a', 'z', 'ns', 1)]
    expect(areaItems(list, 'z').map((i) => i.code)).toEqual(['a', 'b'])
  })

  it('progresul numără lucrările gata din total', () => {
    expect(progress([it_('a', 'z', 'done'), it_('b', 'z', 'ip'), it_('c', 'z', 'ns')])).toEqual({ done: 1, total: 3, pct: 33 })
    expect(progress([])).toEqual({ done: 0, total: 0, pct: 0 })
  })

  it('linia spre etichetă pleacă de pe marginea zonei', () => {
    expect(nearZone({ t: 'r', x: 0, y: 0, w: 10, h: 10 }, 50, 5)).toEqual([10, 5])
    expect(nearZone({ t: 'c', cx: 0, cy: 0, r: 10 }, 30, 0)).toEqual([10, 0])
  })
})

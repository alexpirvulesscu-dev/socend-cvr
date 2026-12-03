import { describe, expect, it } from 'vitest'
import { zileRo, docName, effectiveEnd, groupByPartner, periodAlert, safeFileName, type ContractDoc, type Partner } from './comercial'

const partners: Partner[] = [
  { id: 'p2', name: 'Ștefan Instal', kind: 'subcontractor' },
  { id: 'p1', name: 'Hidroelectrica', kind: 'client' },
]

function doc(id: string, over: Partial<ContractDoc>): ContractDoc {
  return {
    id,
    partner_id: 'p1',
    parent_id: null,
    doc_type: 'contract',
    number: null,
    title: null,
    doc_date: null,
    start_date: null,
    end_date: null,
    signed: 'nesemnat',
    stage: 'in_curs',
    job_ids: [],
    notes: null,
    file_path: null,
    file_name: null,
    ...over,
  }
}

const docs: ContractDoc[] = [
  doc('c2', { doc_date: '2026-06-01', number: '20/2026' }),
  doc('a1', { doc_type: 'act_aditional', parent_id: 'c1', doc_date: '2026-05-01', signed: 'semnat' }),
  doc('c1', { doc_date: '2026-01-10', number: '5/2026', signed: 'semnat' }),
  doc('n1', { doc_type: 'nda' }),
  doc('s1', { partner_id: 'p2', notes: 'cămine Peștișani' }),
]

describe('groupByPartner', () => {
  it('sortează partenerii alfabetic și pune actele sub contractul lor', () => {
    const g = groupByPartner(partners, docs)
    expect(g.map((x) => x.partner.name)).toEqual(['Hidroelectrica', 'Ștefan Instal'])
    expect(g[0].rows.map((r) => [r.doc.id, r.child])).toEqual([
      ['c1', false],
      ['a1', true],
      ['c2', false],
      ['n1', false],
    ])
    expect(g[0].unsigned).toBe(2)
  })

  it('filtrează după tip de partener', () => {
    expect(groupByPartner(partners, docs, { kind: 'client' }).map((x) => x.partner.id)).toEqual(['p1'])
  })

  it('caută fără diacritice și ascunde partenerii fără rezultat', () => {
    const g = groupByPartner(partners, docs, { q: 'pestisani' })
    expect(g.map((x) => x.partner.id)).toEqual(['p2'])
  })

  it('actul al cărui contract nu se potrivește urcă la nivelul de sus', () => {
    const g = groupByPartner(partners, docs, { q: 'aditional' })
    expect(g[0].rows).toEqual([{ doc: docs[1], child: false }])
  })

  it('păstrează partenerii fără documente când nu se caută', () => {
    const g = groupByPartner(partners, [])
    expect(g).toHaveLength(2)
  })
})

describe('docName', () => {
  it('compune tipul, numărul și denumirea', () => {
    expect(docName(doc('x', { number: ' 12/2026 ', title: 'Lucrări CHE' }))).toBe('Contract nr. 12/2026 · Lucrări CHE')
    expect(docName(doc('x', { doc_type: 'nda' }))).toBe('NDA')
  })
})

describe('safeFileName', () => {
  it('scoate diacriticele și caracterele interzise, păstrează extensia', () => {
    expect(safeFileName('Contract Ștefan (semnat) .pdf')).toBe('Contract-Stefan-semnat-.pdf')
    expect(safeFileName('###')).toBe('document')
  })
})

describe('perioada', () => {
  const today = '2026-12-03'
  const c = doc('c', { end_date: '2026-12-31' })

  it('actul adițional semnat prelungește contractul; cel nesemnat nu', () => {
    const aa = doc('a', { doc_type: 'act_aditional', parent_id: 'c', end_date: '2027-06-30', signed: 'semnat' })
    const aaN = { ...aa, id: 'b', end_date: '2028-01-01', signed: 'nesemnat' as const }
    expect(effectiveEnd(c, [c, aa, aaN])).toBe('2027-06-30')
    expect(periodAlert(c, [c, aa], today)).toBeNull()
  })

  it('expirat = roșu', () => {
    expect(periodAlert({ ...c, end_date: '2026-11-30' }, [], today)?.tone).toBe('neg')
  })

  it('aproape de termen = „Expiră în N zile"', () => {
    expect(periodAlert(c, [], today)?.text).toBe('Expiră în 28 de zile')
  })

  it('fără avertizare: încheiat, fără dată, act adițional, termen departe', () => {
    expect(periodAlert({ ...c, stage: 'incheiat' }, [], today)).toBeNull()
    expect(periodAlert({ ...c, end_date: null }, [], today)).toBeNull()
    expect(periodAlert({ ...c, doc_type: 'act_aditional' }, [], today)).toBeNull()
    expect(periodAlert({ ...c, end_date: '2027-12-31' }, [], today)).toBeNull()
  })
})

describe('zileRo', () => {
  it('pune „de" unde trebuie', () => {
    expect([5, 19, 20, 28, 100, 101, 120].map(zileRo)).toEqual(['5 zile', '19 zile', '20 de zile', '28 de zile', '100 de zile', '101 zile', '120 de zile'])
  })
})

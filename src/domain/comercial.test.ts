import { describe, expect, it } from 'vitest'
import { addDays, execution, zileRo, docName, docScurt, effectiveEnd, gasestePartener, groupByPartner, periodAlert, safeFileName, tinte, tinteDupaSalvare, type ContractDoc, type Partner } from './comercial'

const partners: Partner[] = [
  { id: 'p2', name: 'Ștefan Instal', kind: 'subcontractor' },
  { id: 'p1', name: 'Hidroelectrica', kind: 'client' },
]

function doc(id: string, over: Partial<ContractDoc>): ContractDoc {
  return {
    id,
    partner_id: 'p1',
    parent_id: null,
    project_id: null,
    doc_type: 'contract',
    number: null,
    title: null,
    doc_date: null,
    start_date: null,
    end_date: null,
    termen_zile: null,
    predare_date: null,
    files: [],
    signed: 'nesemnat',
    stage: 'in_curs',
    job_ids: [],
    valoare: null,
    garantie_pct: null,
    notes: null,
    file_path: null,
    file_name: null,
    ...over,
  }
}

const docs: ContractDoc[] = [
  doc('c2', { start_date: '2026-06-01', number: '20/2026' }),
  doc('a1', { doc_type: 'act_aditional', parent_id: 'c1', start_date: '2026-05-01', signed: 'semnat' }),
  doc('c1', { start_date: '2026-01-10', number: '5/2026', signed: 'semnat' }),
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

describe('termenul de execuție (exemplul lui Alex)', () => {
  // contract 1 ian. – 31 mar., 30 de zile de la predarea șantierului
  const c = doc('c', { start_date: '2026-01-01', end_date: '2026-03-31', termen_zile: 30 })

  it('3 oct. + 30 de zile = 2 nov.', () => {
    expect(addDays('2026-10-03', 30)).toBe('2026-11-02')
    expect(addDays('2026-03-31', -30)).toBe('2026-03-01')
  })

  it('predare 1 feb. → gata pe 3 mar., în contract', () => {
    const ex = execution({ ...c, predare_date: '2026-02-01' }, c.end_date)
    expect(ex).toEqual({ latestHandover: '2026-03-01', finish: '2026-03-03', outside: false })
    expect(periodAlert({ ...c, predare_date: '2026-02-01' }, [], '2026-02-10')).toBeNull()
  })

  it('predare 25 mar. → gata pe 24 apr., după contract: roșu', () => {
    const a = periodAlert({ ...c, predare_date: '2026-03-25' }, [], '2026-03-25')
    expect(a?.text).toBe('Depășește contractul')
    expect(a?.tone).toBe('neg')
  })

  it('fără predare, după 1 mar. termenul nu mai încape: roșu', () => {
    expect(periodAlert(c, [], '2026-02-15')).toBeNull()
    expect(periodAlert(c, [], '2026-03-05')?.text).toBe('Timp insuficient')
  })

  it('un act adițional semnat care prelungește repară avertizarea', () => {
    const aa = doc('a', { doc_type: 'act_aditional', parent_id: 'c', end_date: '2026-05-31', signed: 'semnat' })
    expect(periodAlert({ ...c, predare_date: '2026-03-25' }, [c, aa], '2026-03-25')).toBeNull()
  })
})

describe('tinte · ce duce un contract în Situații', () => {
  const proiecte = [
    {
      id: 'pr',
      jobs: [
        { id: 'j1', subcontractor: 'Stefan Instal' },
        { id: 'j2', subcontractor: null },
        { id: 'j3', subcontractor: 'Alt Subcontractor' },
      ],
    },
  ]

  it('contractul cu clientul, fără joburi alese: garanția merge pe toate joburile proiectului', () => {
    const d = doc('c', { project_id: 'pr', garantie_pct: 5, number: '12/2026' })
    expect(tinte(d, [d], partners, proiecte)).toEqual([
      { jobId: 'j1', party: 'client', pct: 5, numar: null },
      { jobId: 'j2', party: 'client', pct: 5, numar: null },
      { jobId: 'j3', party: 'client', pct: 5, numar: null },
    ])
  })

  it('contractul cu subcontractorul: doar joburile pe care e trecut el, cu numărul contractului', () => {
    const d = doc('s', { partner_id: 'p2', project_id: 'pr', garantie_pct: 10, number: ' 241/19.08.2026 ' })
    expect(tinte(d, [d], partners, proiecte)).toEqual([{ jobId: 'j1', party: 'sub', pct: 10, numar: 'Contract nr. 241/19.08.2026' }])
  })

  it('joburile alese pe document au întâietate', () => {
    const d = doc('s', { partner_id: 'p2', project_id: 'pr', garantie_pct: 10, job_ids: ['j2'] })
    expect(tinte(d, [d], partners, proiecte).map((t) => t.jobId)).toEqual(['j2'])
  })

  it('actul adițional fără garanție o ia pe cea din contract și numărul contractului', () => {
    const baza = doc('c', { partner_id: 'p2', garantie_pct: 5, number: '7/2026' })
    const act = doc('a', { partner_id: 'p2', parent_id: 'c', doc_type: 'act_aditional', project_id: 'pr', number: '1' })
    expect(tinte(act, [baza, act], partners, proiecte)).toEqual([{ jobId: 'j1', party: 'sub', pct: 5, numar: 'Contract nr. 7/2026' }])
    // contractul-cadru nu are proiect; la salvarea lui se aplică actele lui
    expect(tinte(baza, [baza, act], partners, proiecte)).toEqual([])
    expect(tinteDupaSalvare('c', [baza, act], partners, proiecte)).toHaveLength(1)
  })

  it('fără garanție scrisă nu se schimbă nimic; NDA-ul și documentul fără proiect nu duc nimic', () => {
    const d = doc('c', { project_id: 'pr' })
    expect(tinte(d, [d], partners, proiecte).every((t) => t.pct === null)).toBe(true)
    expect(tinte(doc('n', { project_id: 'pr', doc_type: 'nda', garantie_pct: 5 }), [], partners, proiecte)).toEqual([])
    expect(tinte(doc('f', { garantie_pct: 5 }), [], partners, proiecte)).toEqual([])
  })

  it('numele scurt și căutarea partenerului fără diacritice', () => {
    expect(docScurt(doc('a', { doc_type: 'act_aditional', number: '2/09.09.2026' }))).toBe('Act adițional 2/09.09.2026')
    expect(docScurt(doc('c', {}))).toBe('Contract')
    expect(gasestePartener(partners, ' stefan instal ', 'subcontractor')?.id).toBe('p2')
    expect(gasestePartener(partners, 'Stefan Instal', 'client')).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { aceeasiFirma, aduna, adunaBani, baniClient, cheieFactura, cifre, docDinPnl, fin, gasesteInPnl, pctProdus, pnlPlatita, stadiu, stareSit, type Alocare, type Miscare, type PnlFactura, type Sit } from './sitfin'

// Cifrele din „Situație financiară Rofcons - Geomil" (Excelul lui Alex, dec. 2026).
const sit = (id: string, partener: string, date: string, val: number, o: Partial<Sit> = {}): Sit => ({
  id,
  src: 'man',
  jobId: 'j',
  party: 'sub',
  partener,
  nr: 1,
  date,
  val,
  stare: 'semnata',
  lucrari: [],
  text: null,
  ...o,
})
let n = 0
const mv = (partener: string, kind: Miscare['kind'], data: string, suma: number, document = ''): Miscare => ({
  id: `m${n++}`,
  party: 'sub',
  partener,
  kind,
  data,
  document,
  suma,
})

const GEOMIL = [
  sit('g1', 'Geomil Forte', '2026-08-31', 62790.05, { nr: 1 }),
  sit('g2', 'Geomil Forte', '2026-10-31', 32495.33, { nr: 2 }),
  sit('g3', 'Geomil Forte', '2026-11-30', 12872.02, { nr: 3 }),
  sit('g4', 'Geomil Forte', '2026-12-18', 4398.75, { nr: 4 }),
]
const GEOMIL_MV = [
  mv('Geomil Forte', 'plata', '2026-08-24', 8300, 'Factura 080'),
  mv('Geomil Forte', 'plata', '2026-08-28', 9000, 'Factura 82'),
  mv('Geomil Forte', 'plata', '2026-09-09', 45490.05, 'Factura 86'),
  mv('Geomil Forte', 'plata', '2026-10-30', 20000, 'Factura 99'),
  mv('Geomil Forte', 'plata', '2026-12-07', 27000, 'Factura 109'),
  mv('Geomil Forte', 'deducere', '2026-08-31', 17856, 'Salarii august'),
  mv('Geomil Forte', 'deducere', '2026-09-30', 21315, 'Salarii septembrie'),
]

describe('fin · contul unui partener', () => {
  it('plățile nealocate acoperă situațiile cele mai vechi; deducerile nu se scad singure', () => {
    const f = fin('sub', 'Geomil Forte', GEOMIL, GEOMIL_MV, [])
    expect(f.tot.val).toBe(112556.15)
    expect(f.tot.platit).toBe(109790.05)
    expect(f.tot.dedus).toBe(0)
    expect(f.tot.rest).toBe(2766.1)
    expect(f.tot.dedRamas).toBe(39171)
    expect(f.tot.n).toBe(1)
    expect(f.rows.map((r) => r.rest)).toEqual([0, 0, 0, 2766.1])
    expect(stareSit(GEOMIL[3], f.rows[3])).toEqual({ text: 'Parțial', tone: 'warn' })
    expect(stareSit(GEOMIL[0], f.rows[0])).toEqual({ text: 'Plătit', tone: 'pos' })
  })

  it('o deducere aplicată pe o situație îi stinge restul și rămâne cu diferența de dedus', () => {
    const ded = GEOMIL_MV[5]
    const a: Alocare[] = [{ id: 'a1', miscare_id: ded.id, sit_id: 'g4', suma: 2766.1 }]
    const f = fin('sub', 'geomil forte', GEOMIL, GEOMIL_MV, a)
    expect(f.tot.rest).toBe(0)
    expect(f.tot.dedus).toBe(2766.1)
    expect(f.ded.find((d) => d.id === ded.id)!.ramas).toBe(15089.9)
    expect(f.rows[3].din.map((d) => d.camp)).toEqual(['dedus', 'platit'])
    expect(f.avans).toBe(0)
  })

  it('factura 007 Rofcons: lucrări 58.028 = plată 28.032 + salarii 29.996', () => {
    const S = [
      sit('pot1', 'ROFCONS S.R.L.', '2026-10-30', 14400),
      sit('rac2', 'ROFCONS S.R.L.', '2026-10-30', 36428, { nr: 2 }),
      sit('pt4', 'ROFCONS S.R.L.', '2026-10-30', 7200, { nr: 3 }),
    ]
    const p = mv('Rofcons s.r.l.', 'plata', '2026-10-30', 28032, 'Factura 007')
    const d1 = mv('Rofcons s.r.l.', 'deducere', '2026-08-31', 2679, 'Salarii august')
    const d2 = mv('Rofcons s.r.l.', 'deducere', '2026-09-30', 27317, 'Salarii septembrie')
    const a: Alocare[] = [
      { id: '1', miscare_id: p.id, sit_id: 'pot1', suma: 14400 },
      { id: '2', miscare_id: p.id, sit_id: 'rac2', suma: 13632 },
      { id: '3', miscare_id: d1.id, sit_id: 'rac2', suma: 2679 },
      { id: '4', miscare_id: d2.id, sit_id: 'rac2', suma: 20117 },
      { id: '5', miscare_id: d2.id, sit_id: 'pt4', suma: 7200 },
    ]
    const f = fin('sub', 'ROFCONS S.R.L.', S, [p, d1, d2], a)
    expect(f.tot).toMatchObject({ val: 58028, platit: 28032, dedus: 29996, rest: 0, dedRamas: 0 })
  })

  it('garanția scade din ce e de plată; plata peste tot ce e semnat e avans', () => {
    const S = [sit('a', 'X', '2026-01-31', 10000)]
    const f = fin('sub', 'X', S, [mv('X', 'plata', '2026-02-01', 9800)], [], () => 5)
    expect(f.rows[0]).toMatchObject({ gar: 500, dePlata: 9500, platit: 9500, rest: 0 })
    expect(f.avans).toBe(300)
  })

  it('ciorna nu intră la bani, iar alocarea nu poate depăși restul situației', () => {
    const S = [sit('a', 'X', '2026-01-31', 1000), sit('b', 'X', '2026-02-28', 5000, { stare: 'ciorna', nr: 2 })]
    const d = mv('X', 'deducere', '2026-02-01', 4000)
    const f = fin('sub', 'X', S, [d], [{ id: '1', miscare_id: d.id, sit_id: 'a', suma: 4000 }])
    expect(f.rows).toHaveLength(1)
    expect(f.rows[0].dedus).toBe(1000)
    expect(f.ded[0].ramas).toBe(3000)
    expect(stareSit(S[1], undefined).text).toBe('Ciornă')
  })

  it('beneficiarul are aceleași reguli, cu alte cuvinte', () => {
    const S = [sit('c', 'ADC', '2026-10-30', 20000, { party: 'client' })]
    const f = fin('client', 'ADC', S, [], [])
    expect(stareSit(S[0], f.rows[0])).toEqual({ text: 'De facturat', tone: 'info' })
    const cuFactura = { ...S[0], facturaNr: 'SOC 12' }
    expect(stareSit(cuFactura, f.rows[0])).toEqual({ text: 'Neîncasat', tone: 'neg' })
    expect(stadiu(S[0], f.rows[0])).toBe('semnata')
    expect(stadiu(cuFactura, f.rows[0])).toBe('facturata')
    expect(stadiu(S[0], undefined)).toBe('ciorna')
    expect(fin('sub', 'ADC', S, [], []).rows).toHaveLength(0)
  })
})

describe('cifre · jobul pe o parte', () => {
  it('ce e măsurat se consideră produs: În lucru nu e niciodată negativ', () => {
    const f = fin('sub', 'Geomil Forte', GEOMIL, GEOMIL_MV, [])
    const c = cifre({ contract: 177660.75, produs: 98259.18 }, GEOMIL, f.rows)
    expect(c).toEqual({ contract: 177660.75, produs: 112556.15, masurat: 112556.15, wip: 0, sem: 112556.15, rest: 2766.1, n: 1, deFacturat: 4398.75 })
  })

  it('În lucru = produs minus măsurat; totalurile se adună', () => {
    const c = cifre({ contract: 35951.99, produs: 35951.99 }, [], [])
    expect(c.wip).toBe(35951.99)
    const t = aduna([c, null, cifre({ contract: 100, produs: 40 }, [], [])])
    expect(t).toMatchObject({ contract: 36051.99, produs: 35991.99, wip: 35991.99, rest: 0 })
  })
})

describe('baniClient · banii unui proiect, pentru lista de proiecte', () => {
  const sits = [
    sit('b1', 'ADC', '2026-10-30', 1000, { party: 'client', nr: 1, facturaNr: 'F 12', facturaData: '2026-11-01' }),
    sit('b2', 'ADC', '2026-11-30', 500, { party: 'client', nr: 2 }),
    sit('b3', 'ADC', '2026-12-10', 300, { party: 'client', nr: 3, stare: 'ciorna' }),
  ]
  const plata: Miscare = { id: 'p1', party: 'client', partener: 'ADC', kind: 'plata', data: '2026-11-20', document: 'OP 1', suma: 400 }
  const f = fin('client', 'ADC', sits, [plata], [], () => 10)
  const c = cifre({ contract: 5000, produs: 2000 }, sits, f.rows)
  const b = baniClient(c, f.rows, '2026-12-01')

  it('aceleași cifre ca în Situații: produs, măsurat, în lucru, semnat', () => {
    expect(b.contract).toBe(5000)
    expect(b.produs).toBe(2000)
    expect(b.masurat).toBe(1800)
    expect(b.wip).toBe(200)
    expect(b.semnat).toBe(1500)
    expect(pctProdus(b)).toBe(0.4)
  })

  it('de facturat = semnat fără factură; neîncasat = restul celor facturate, cu vârsta de la factură', () => {
    expect(b.deFacturat).toBe(500)
    // S1: 1.000 − 100 garanție − 400 încasat
    expect(b.neincasat).toBe(500)
    expect(b.varsta).toBe(30)
    expect(b.garantii).toBe(150)
  })

  it('proiectele se adună; vârsta e ponderată cu suma neîncasată', () => {
    const alt = { ...b, neincasat: 1500, varsta: 10 }
    const t = adunaBani([b, alt])
    expect(t.produs).toBe(4000)
    expect(t.neincasat).toBe(2000)
    expect(t.varsta).toBe(15)
    expect(adunaBani([]).varsta).toBeNull()
  })
})

describe('facturile din P&L', () => {
  const pf = (o: Partial<PnlFactura>): PnlFactura => ({ projectId: 'p1', party: 'client', partener: 'ELSACO ELECTRONIC SRL', nr: 'F412', suma: 371805.5, data: '2026-09-20', dataPlata: '2026-10-01', status: 'Încasat', ...o })
  const L = [pf({}), pf({ nr: '401', suma: 31270 }), pf({ projectId: 'p2', nr: 'F412', suma: 1 }), pf({ party: 'sub', partener: 'Geomil Forte S.R.L.', nr: '0109', suma: 27000, status: 'În așteptare', dataPlata: null })]

  it('numărul se potrivește fără serie, spații și zerouri din față', () => {
    expect(cheieFactura('F 0412')).toBe('412')
    expect(cheieFactura('SOC412')).toBe('412')
    expect(cheieFactura(' 412 ')).toBe('412')
    expect(cheieFactura('AB-c')).toBe('ABC')
  })

  it('caută în același proiect și pe aceeași parte', () => {
    expect(gasesteInPnl({ party: 'client', partener: 'Elsaco', facturaNr: '412' }, 'p1', L)?.suma).toBe(371805.5)
    expect(gasesteInPnl({ party: 'client', partener: 'Elsaco', facturaNr: '412' }, 'p2', L)?.suma).toBe(1)
    expect(gasesteInPnl({ party: 'client', partener: 'Elsaco', facturaNr: '999' }, 'p1', L)).toBeUndefined()
    expect(gasesteInPnl({ party: 'client', partener: 'Elsaco', facturaNr: null }, 'p1', L)).toBeUndefined()
    expect(gasesteInPnl({ party: 'sub', partener: 'Elsaco', facturaNr: '412' }, 'p1', L)).toBeUndefined()
  })

  it('la subcontractor se cere și același nume, cu sau fără S.R.L.', () => {
    expect(gasesteInPnl({ party: 'sub', partener: 'Geomil Forte', facturaNr: '109' }, 'p1', L)?.suma).toBe(27000)
    expect(gasesteInPnl({ party: 'sub', partener: 'Rofcons', facturaNr: '109' }, 'p1', L)).toBeUndefined()
    expect(aceeasiFirma('ROFCONS S.R.L.', 'Rofcons')).toBe(true)
    expect(aceeasiFirma('', 'Rofcons')).toBe(false)
  })

  it('doar „Încasat" și „Plătit" se pot înregistra; textul mișcării e mereu același', () => {
    expect(pnlPlatita(L[0])).toBe(true)
    expect(pnlPlatita(L[3])).toBe(false)
    expect(pnlPlatita(pf({ status: 'Parțial încasat' }))).toBe(false)
    expect(docDinPnl(L[0])).toBe('Factura F412 · din P&L')
  })
})

import { describe, expect, it } from 'vitest'
import { clientiFolositi, culoriClienti, fundalClient } from './clienti'

describe('culoarea clientului', () => {
  const c = culoriClienti(['Elsaco', 'EM Grup', 'ADC', null, 'Zeta', 'Beta', 'elsaco'])
  it('Elsaco roșu, EM Grup albastru, ADC verde, fără să conteze literele mari', () => {
    expect(fundalClient(c, 'Elsaco')).toBe('!bg-client-red')
    expect(fundalClient(c, 'em grup')).toBe('!bg-client-blue')
    expect(fundalClient(c, 'ADC ')).toBe('!bg-client-green')
  })
  it('ceilalți clienți primesc pe rând galben, mov; fără client = alb', () => {
    expect(fundalClient(c, 'Beta')).toBe('!bg-client-yellow')
    expect(fundalClient(c, 'Zeta')).toBe('!bg-client-purple')
    expect(fundalClient(c, null)).toBe('')
  })
  it('sugestiile: fiecare client o dată', () => {
    expect(clientiFolositi(['ADC', 'ADC', ' EM Grup', null, ''])).toEqual(['ADC', 'EM Grup'])
  })
})

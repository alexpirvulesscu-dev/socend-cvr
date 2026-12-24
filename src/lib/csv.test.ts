import { describe, expect, it } from 'vitest'
import { csv } from './csv'

describe('csv pentru Excel', () => {
  it('separator „;", zecimale cu virgulă, ghilimele unde e nevoie', () => {
    const t = csv([
      ['Proiect', 'Valoare'],
      ['ADC - Bess Potlogi', 32000.5],
      ['Nume cu ; și "ghilimele"', 0],
    ])
    expect(t.charCodeAt(0)).toBe(0xfeff)
    expect(t.slice(1).split('\r\n')).toEqual(['Proiect;Valoare', 'ADC - Bess Potlogi;32000,5', '"Nume cu ; și ""ghilimele""";0', ''])
  })
})

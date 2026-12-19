// Culoarea clientului pe cardul de proiect (sugestia lui Alex, 18.12): un
// pastel foarte deschis pe client. Elsaco roșu, EM Grup albastru, ADC verde;
// ceilalți clienți primesc, în ordine alfabetică, galben, mov, portocaliu.
// Fără client = cardul rămâne alb.

const FIXE: Record<string, string> = { elsaco: 'red', 'em grup': 'blue', adc: 'green' }
const RESTUL = ['yellow', 'purple', 'orange']

const cheie = (c: string) => c.trim().toLowerCase()

/** Culoarea fiecărui client, din lista tuturor clienților (aceeași pe orice ecran). */
export function culoriClienti(clienti: (string | null | undefined)[]): Map<string, string> {
  const out = new Map<string, string>()
  const altii = [...new Set(clienti.filter((c): c is string => !!c && !!c.trim()).map(cheie))]
    .filter((c) => !FIXE[c])
    .sort((a, b) => a.localeCompare(b, 'ro'))
  for (const [c, v] of Object.entries(FIXE)) out.set(c, v)
  altii.forEach((c, i) => out.set(c, RESTUL[i % RESTUL.length]))
  return out
}

/** Clasa de fundal a cardului, sau '' pentru proiectele fără client. */
export function fundalClient(culori: Map<string, string>, client: string | null | undefined): string {
  const v = client ? culori.get(cheie(client)) : undefined
  return v ? BG[v] : ''
}

// clase scrise întregi, ca Tailwind să le găsească
const BG: Record<string, string> = {
  red: '!bg-client-red',
  blue: '!bg-client-blue',
  green: '!bg-client-green',
  yellow: '!bg-client-yellow',
  purple: '!bg-client-purple',
  orange: '!bg-client-orange',
}

/** Clienții deja folosiți, pentru sugestiile din câmpul „Client". */
export const clientiFolositi = (clienti: (string | null | undefined)[]) =>
  [...new Set(clienti.filter((c): c is string => !!c && !!c.trim()).map((c) => c.trim()))].sort((a, b) =>
    a.localeCompare(b, 'ro')
  )

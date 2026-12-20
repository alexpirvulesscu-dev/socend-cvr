// Nivelul de acces al celui logat (0057).
//  · complet  = birou (admin, finance): vede tot, ca până acum
//  · executie = vede trackerul, cantitățile și numele; fără prețuri, valori, oferte,
//               situații sau comercial; doar citește
// Ascunderea o ține baza de date: nivelul Execuție nu are voie pe tabelele cu
// bani și citește vederile cvr_x_*, din care prețurile sunt deja scoase.
// Aici doar alegem sursa potrivită și ascundem ce nu are rost să apară gol.
import { createContext, useContext } from 'react'

export type Nivel = 'complet' | 'executie'

let nivel: Nivel = 'complet'

/** Se pune o singură dată, înainte să se deseneze aplicația. */
export function setNivel(n: Nivel): void {
  nivel = n
}
export const getNivel = (): Nivel => nivel

const VEDERI: Record<string, string> = {
  projects: 'cvr_x_projects',
  jobs: 'cvr_x_jobs',
  cvr_trackers: 'cvr_x_trackers',
  cvr_tracker_rows: 'cvr_x_tracker_rows',
}

/** Tabelul din care se CITEȘTE: la Execuție, vederea fără prețuri. */
export const sursa = (tabel: string): string => (nivel === 'executie' ? (VEDERI[tabel] ?? tabel) : tabel)

export const MESAJ_DOAR_CITIRE = 'Nivelul Execuție poate doar vedea.'

export const NivelCtx = createContext<Nivel>('complet')
/** true = vede banii și poate scrie. */
export const useComplet = (): boolean => useContext(NivelCtx) === 'complet'

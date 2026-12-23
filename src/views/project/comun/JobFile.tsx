// Ce adaugă pagina proiectului la filele oricărui tracker: fila „Listă de
// remedieri" a jobului, cardul „Documente atașate" din josul Sumarului (doar
// nivelul complet) și butonul discret „Marchează finalizat" din dreapta filelor.
import type { ReactNode } from 'react'

/** Un document vechi, doar cu numele scris în tracker (fără fișier). */
export interface DocVechi {
  fisier: string
  ce: string
  tip?: string
  titlu?: string
}

export interface JobExtras {
  /** conținutul filei „Listă de remedieri" */
  remedieri: ReactNode
  /** câte remedieri nefinalizate are jobul */
  deschise: number
  /** butonul de finalizare a jobului; lipsește la nivelul Execuție */
  finalizare?: ReactNode
  /** cardul „Documente atașate" din josul Sumarului; lipsește la nivelul Execuție */
  oferte?: (vechi?: DocVechi[]) => ReactNode
  /** deschide jobul în „Situații de lucrări"; lipsește la nivelul Execuție */
  spreSituatii?: () => void
  /** nivelul Execuție: fără fila „Situații de lucrări" */
  faraBani?: boolean
}

export const remTab = (x: JobExtras) => ({
  value: 'remedieri' as const,
  label: `Listă de remedieri${x.deschise > 0 ? ` · ${x.deschise}` : ''}`,
})

/** Filele unui tracker, potrivite nivelului: fără „Situații" la Execuție. */
export function file<T extends string>(
  x: JobExtras,
  opts: { value: T; label: ReactNode; disabled?: boolean }[]
): { value: T; label: ReactNode; disabled?: boolean }[] {
  return x.faraBani ? opts.filter((f) => f.value !== 'situatii') : opts
}

/** Rândul cu filele trackerului, iar în dreapta butonul de finalizare. */
export function FileRow({ x, children }: { x: JobExtras; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="max-w-full overflow-x-auto">{children}</div>
      {x.finalizare}
    </div>
  )
}

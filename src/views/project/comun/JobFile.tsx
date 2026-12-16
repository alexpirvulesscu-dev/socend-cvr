// Ce adaugă pagina proiectului la filele oricărui tracker: fila „Listă de
// remedieri" a jobului și butonul discret „Marchează finalizat" din dreapta filelor.
import type { ReactNode } from 'react'

export interface JobExtras {
  /** conținutul filei „Listă de remedieri" */
  remedieri: ReactNode
  /** câte remedieri nefinalizate are jobul */
  deschise: number
  /** butonul de finalizare a jobului */
  finalizare: ReactNode
}

export const remTab = (x: JobExtras) => ({
  value: 'remedieri' as const,
  label: `Listă de remedieri${x.deschise > 0 ? ` · ${x.deschise}` : ''}`,
})

/** Rândul cu filele trackerului, iar în dreapta butonul de finalizare. */
export function FileRow({ x, children }: { x: JobExtras; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="max-w-full overflow-x-auto">{children}</div>
      {x.finalizare}
    </div>
  )
}

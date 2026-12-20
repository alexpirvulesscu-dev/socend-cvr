// Ofertele (0058): fișiere Excel sau PDF legate de un proiect și, de obicei, de
// un job. Același rând se vede în fila „Oferte" a jobului și în „Comercial".
// Doar nivelul complet le vede: baza de date refuză pe toți ceilalți.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { safeFileName } from '../domain/comercial'

const BUCKET = 'cvr-oferte'
const COLS = 'id, project_id, job_id, file_name, file_path, size_bytes, created_at'

export interface Oferta {
  id: string
  project_id: string
  /** null = oferta e pe tot proiectul */
  job_id: string | null
  file_name: string
  file_path: string
  size_bytes: number | null
  created_at: string
}

export const OFERTA_EXT = /\.(xlsx|xlsm|xls|pdf)$/i
const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  xls: 'application/vnd.ms-excel',
}
export const extOf = (name: string) => (name.split('.').pop() ?? '').toLowerCase()

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

/** Toate ofertele (sunt puține); `activ = false` nu citește nimic. */
export function useOferte(activ = true) {
  const [items, setItems] = useState<Oferta[] | null>(activ ? null : [])
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    if (!activ) return
    const { data, error } = await supabase.from('cvr_oferte').select(COLS).order('created_at')
    if (error) return setError(msg(error))
    setError(null)
    setItems((data ?? []) as Oferta[])
  }, [activ])
  useEffect(() => {
    void reload()
  }, [reload])
  return { items, error, reload }
}

/** Urcă fișierele și le leagă de proiect și job. Dacă rândul nu se salvează, fișierul urcat se șterge. */
export async function addOferte(projectId: string, jobId: string | null, files: File[]): Promise<void> {
  for (const [i, f] of files.entries()) {
    const path = `${projectId}/${Date.now()}-${i}-${safeFileName(f.name)}`
    const up = await supabase.storage
      .from(BUCKET)
      .upload(path, f, { contentType: MIME[extOf(f.name)] ?? f.type, upsert: false })
    if (up.error) throw new Error(`„${f.name}" nu a urcat: ${msg(up.error)}`)
    const { error } = await supabase
      .from('cvr_oferte')
      .insert({ project_id: projectId, job_id: jobId, file_name: f.name, file_path: path, size_bytes: f.size })
    if (error) {
      await supabase.storage.from(BUCKET).remove([path])
      throw new Error(`„${f.name}" nu s-a salvat: ${msg(error)}`)
    }
  }
}

export async function deleteOferta(o: Oferta): Promise<void> {
  const { error } = await supabase.from('cvr_oferte').delete().eq('id', o.id)
  if (error) throw new Error(msg(error))
  await supabase.storage.from(BUCKET).remove([o.file_path])
}

/** PDF-ul se deschide într-o filă nouă; Excelul se descarcă. Linkul ține 60 de secunde. */
export async function openOferta(o: Oferta): Promise<void> {
  const pdf = extOf(o.file_name) === 'pdf'
  // fereastra se deschide înainte de await, altfel browserul o blochează
  const w = pdf ? window.open('', '_blank') : null
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(o.file_path, 60, pdf ? undefined : { download: o.file_name })
  if (error || !data) {
    w?.close()
    throw new Error(error ? msg(error) : 'Link indisponibil')
  }
  if (w) {
    w.location.href = data.signedUrl
    return
  }
  const a = document.createElement('a')
  a.href = data.signedUrl
  a.download = o.file_name
  document.body.appendChild(a)
  a.click()
  a.remove()
}

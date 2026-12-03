// Comercial (0035): parteneri, contracte și fișierele semnate.
// Accesul îl hotărăște baza de date (cvr_comercial_access). Aplicația doar
// întreabă, ca să știe dacă arată fila; RLS refuză oricum pe toți ceilalți.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { safeFileName, type ContractDoc, type Partner } from '../domain/comercial'

const BUCKET = 'cvr-contracte'
const DOC_COLS = 'id, partner_id, parent_id, doc_type, number, title, doc_date, start_date, end_date, signed, stage, job_ids, notes, file_path, file_name'

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

/** true doar pentru emailurile din lista de acces; null cât timp se verifică. */
export function useComercialAccess(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    supabase.rpc('cvr_comercial_access').then(({ data, error }) => {
      if (alive) setOk(!error && data === true)
    })
    return () => {
      alive = false
    }
  }, [])
  return ok
}

export function useComercial() {
  const [partners, setPartners] = useState<Partner[] | null>(null)
  const [docs, setDocs] = useState<ContractDoc[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [p, d] = await Promise.all([
      supabase.from('cvr_partners').select('id, name, kind'),
      supabase.from('cvr_contracts').select(DOC_COLS),
    ])
    if (p.error) return setError(msg(p.error))
    if (d.error) return setError(msg(d.error))
    setPartners((p.data ?? []) as Partner[])
    setDocs((d.data ?? []) as ContractDoc[])
    setError(null)
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { partners, docs, error, reload }
}

export async function savePartner(p: { id?: string; name: string; kind: Partner['kind'] }): Promise<void> {
  const row = { name: p.name, kind: p.kind }
  const { error } = p.id
    ? await supabase.from('cvr_partners').update(row).eq('id', p.id)
    : await supabase.from('cvr_partners').insert(row)
  if (error) {
    if (error.code === '23505') throw new Error('Există deja un partener cu acest nume.')
    throw new Error(msg(error))
  }
}

export async function deletePartner(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_partners').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') throw new Error('Partenerul are documente. Șterge-le întâi.')
    throw new Error(msg(error))
  }
}

export type DocInput = Omit<ContractDoc, 'id' | 'file_path' | 'file_name'>

/**
 * Salvează documentul, apoi (dacă e cazul) urcă fișierul semnat.
 * Fișierul vechi se șterge doar după ce cel nou a urcat și rândul a fost actualizat.
 */
export async function saveDoc(input: DocInput, opts: { id?: string; file?: File | null; old?: ContractDoc }): Promise<void> {
  let id = opts.id
  if (id) {
    const { error } = await supabase.from('cvr_contracts').update(input).eq('id', id)
    if (error) throw new Error(msg(error))
  } else {
    const { data, error } = await supabase.from('cvr_contracts').insert(input).select('id').single()
    if (error) throw new Error(msg(error))
    id = (data as { id: string }).id
  }

  if (!opts.file) return
  const path = `${id}/${Date.now()}-${safeFileName(opts.file.name)}`
  const up = await supabase.storage.from(BUCKET).upload(path, opts.file, { contentType: opts.file.type, upsert: false })
  if (up.error) throw new Error(`Documentul s-a salvat, dar fișierul nu a urcat: ${msg(up.error)}`)
  const { error } = await supabase.from('cvr_contracts').update({ file_path: path, file_name: opts.file.name }).eq('id', id)
  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    throw new Error(msg(error))
  }
  if (opts.old?.file_path) await supabase.storage.from(BUCKET).remove([opts.old.file_path])
}

export async function deleteDoc(d: ContractDoc): Promise<void> {
  const { error } = await supabase.from('cvr_contracts').delete().eq('id', d.id)
  if (error) throw new Error(msg(error))
  if (d.file_path) await supabase.storage.from(BUCKET).remove([d.file_path])
}

/** Deschide fișierul semnat printr-un link valabil 60 de secunde. */
export async function openFile(path: string): Promise<void> {
  // fereastra se deschide înainte de await, altfel browserul o blochează
  const w = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60)
  if (error || !data) {
    w?.close()
    throw new Error(error ? msg(error) : 'Link indisponibil')
  }
  if (w) w.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

// Comercial (0035): parteneri, contracte și fișierele semnate.
// Accesul îl hotărăște baza de date (cvr_comercial_access). Aplicația doar
// întreabă, ca să știe dacă arată fila; RLS refuză oricum pe toți ceilalți.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { gasestePartener, safeFileName, type ContractDoc, type Partner, type PartnerKind, type StoredFile, type Tinta } from '../domain/comercial'

const BUCKET = 'cvr-contracte'
const DOC_COLS = 'id, partner_id, parent_id, project_id, doc_type, number, title, doc_date, start_date, end_date, termen_zile, predare_date, signed, stage, job_ids, valoare, garantie_pct, notes, file_path, file_name, files'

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

export type DocInput = Omit<ContractDoc, 'id' | 'file_path' | 'file_name' | 'files'>

/**
 * Salvează documentul, urcă fișierele noi și le scoate pe cele șterse.
 * Dacă un fișier nu urcă, cele urcate deja în pasul ăsta se șterg și nimic nu se schimbă în listă.
 * Fișierele scoase se șterg din storage doar după ce lista nouă e salvată.
 */
export async function saveDoc(
  input: DocInput,
  opts: { id?: string; keep: StoredFile[]; add: File[]; remove: StoredFile[] }
): Promise<string> {
  let id = opts.id
  if (id) {
    const { error } = await supabase.from('cvr_contracts').update(input).eq('id', id)
    if (error) throw new Error(msg(error))
  } else {
    const { data, error } = await supabase.from('cvr_contracts').insert(input).select('id').single()
    if (error) throw new Error(msg(error))
    id = (data as { id: string }).id
  }
  if (opts.add.length === 0 && opts.remove.length === 0) return id

  const uploaded: StoredFile[] = []
  for (const [i, f] of opts.add.entries()) {
    const path = `${id}/${Date.now()}-${i}-${safeFileName(f.name)}`
    const up = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type, upsert: false })
    if (up.error) {
      if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded.map((u) => u.path))
      throw new Error(`Documentul s-a salvat, dar fișierul „${f.name}" nu a urcat: ${msg(up.error)}`)
    }
    uploaded.push({ path, name: f.name })
  }

  const { error } = await supabase.from('cvr_contracts').update({ files: [...opts.keep, ...uploaded] }).eq('id', id)
  if (error) {
    if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded.map((u) => u.path))
    throw new Error(msg(error))
  }
  if (opts.remove.length) await supabase.storage.from(BUCKET).remove(opts.remove.map((r) => r.path))
  return id
}

export async function deleteDoc(d: ContractDoc): Promise<void> {
  const { error } = await supabase.from('cvr_contracts').delete().eq('id', d.id)
  if (error) throw new Error(msg(error))
  const paths = [...(d.files ?? []).map((f) => f.path), ...(d.file_path ? [d.file_path] : [])]
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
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

// ── Legătura cu proiectele și cu „Situații de lucrări" (0059) ─────────────

/** Duce garanția și numărul de contract pe joburi: garanția în Situații, numărul pe trackerul jobului. */
export async function aplicaTinte(t: Tinta[]): Promise<void> {
  const gar = t.filter((x) => x.pct !== null).map((x) => ({ job_id: x.jobId, party: x.party, pct: x.pct }))
  if (gar.length) {
    const { error } = await supabase.from('cvr_sit_garantii').upsert(gar, { onConflict: 'job_id,party' })
    if (error) throw new Error(msg(error))
  }
  const nr = new Map(t.filter((x) => x.numar).map((x) => [x.jobId, x.numar!]))
  if (nr.size === 0) return
  const { data, error } = await supabase.from('cvr_trackers').select('id, job_id, config').in('job_id', [...nr.keys()])
  if (error) throw new Error(msg(error))
  for (const tr of (data ?? []) as { id: string; job_id: string; config: Record<string, unknown> | null }[]) {
    const c = tr.config ?? {}
    const numar = nr.get(tr.job_id)
    // doar trackerele cu un singur contract de subcontractor; cele cu mai multe rămân cum sunt
    if (!('contractSub' in c) || c.contractSub === numar) continue
    const { error: uErr } = await supabase.from('cvr_trackers').update({ config: { ...c, contractSub: numar } }).eq('id', tr.id)
    if (uErr) throw new Error(msg(uErr))
  }
}

/** Partenerii din Comercial, pentru listele din „Editează". Gol pentru conturile fără acces. */
export function usePartners(): Partner[] {
  const [l, setL] = useState<Partner[]>([])
  useEffect(() => {
    let alive = true
    supabase
      .from('cvr_partners')
      .select('id, name, kind')
      .then(({ data }) => {
        if (alive) setL((data ?? []) as Partner[])
      })
    return () => {
      alive = false
    }
  }, [])
  return l
}

/** Numele scris în „Editează" intră în lista de parteneri, dacă nu e deja acolo. */
export async function asiguraPartener(partners: Partner[], nume: string, kind: PartnerKind): Promise<void> {
  const name = nume.trim()
  if (!name || gasestePartener(partners, name, kind)) return
  const { error } = await supabase.from('cvr_partners').insert({ name, kind })
  if (error && error.code !== '23505') throw new Error(msg(error))
}

/** Documentele unui proiect, cu numele partenerului. Gol pentru conturile fără acces la Comercial. */
export function useContracteProiect(projectId: string, activ: boolean): (ContractDoc & { partener: string })[] {
  const [l, setL] = useState<(ContractDoc & { partener: string })[]>([])
  useEffect(() => {
    if (!activ) return
    let alive = true
    void Promise.all([
      supabase.from('cvr_contracts').select(DOC_COLS).eq('project_id', projectId).order('start_date'),
      supabase.from('cvr_partners').select('id, name'),
    ]).then(([d, p]) => {
      if (!alive || d.error || p.error) return
      const nume = new Map(((p.data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name]))
      setL(((d.data ?? []) as ContractDoc[]).map((x) => ({ ...x, partener: nume.get(x.partner_id) ?? '' })))
    })
    return () => {
      alive = false
    }
  }, [projectId, activ])
  return activ ? l : []
}

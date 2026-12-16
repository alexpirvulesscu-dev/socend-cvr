// Lista de remedieri a unui job (0045, 0047, 0048: cvr_snags): nume (body),
// descriere, locație și stare. Scrierile sunt optimiste: lista se schimbă pe
// loc, iar la eroare revine și anunță.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/Toast'

export type SnagSt = 'ns' | 'ip' | 'done'

export interface Snag {
  id: string
  /** numele remedierii */
  body: string
  description: string | null
  location: string | null
  status: SnagSt
  done_at: string | null
  created_at: string
}

const COLS = 'id, body, description, location, status, done_at, created_at'

export function useSnags(projectId: string, jobId: string | null) {
  const [items, setItems] = useState<Snag[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!jobId) {
      setItems([])
      setLoading(false)
      return
    }
    const { data, error } = await supabase
      .from('cvr_snags')
      .select(COLS)
      .eq('project_id', projectId)
      .eq('job_id', jobId)
      .order('created_at')
    if (error) setError(error.message)
    else {
      setError(null)
      setItems((data ?? []) as Snag[])
    }
    setLoading(false)
  }, [projectId, jobId])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  async function add(name: string, description: string, location: string) {
    const { data, error } = await supabase
      .from('cvr_snags')
      .insert({
        project_id: projectId,
        job_id: jobId,
        body: name.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
      })
      .select(COLS)
      .single()
    if (error) {
      toast(`Nu s-a salvat: ${error.message}`)
      return false
    }
    setItems((xs) => [...xs, data as Snag])
    return true
  }

  function setStatus(s: Snag, status: SnagSt) {
    const next = { status, done: status === 'done', done_at: status === 'done' ? new Date().toISOString() : null }
    setItems((xs) => xs.map((x) => (x.id === s.id ? { ...x, status, done_at: next.done_at } : x)))
    void supabase
      .from('cvr_snags')
      .update(next)
      .eq('id', s.id)
      .then(({ error }) => {
        if (!error) return
        setItems((xs) => xs.map((x) => (x.id === s.id ? s : x)))
        toast(`Nu s-a salvat: ${error.message}`)
      })
  }

  function remove(s: Snag) {
    setItems((xs) => xs.filter((x) => x.id !== s.id))
    void supabase
      .from('cvr_snags')
      .delete()
      .eq('id', s.id)
      .then(({ error }) => {
        if (!error) return
        setItems((xs) => [...xs, s].sort((a, b) => a.created_at.localeCompare(b.created_at)))
        toast(`Nu s-a șters: ${error.message}`)
      })
  }

  return { items, loading, error, add, setStatus, remove, reload: load }
}

/** Câte remedieri nefinalizate are jobul (pe fila „Listă de remedieri"). */
export function openCount(items: Snag[]): number {
  return items.filter((s) => s.status !== 'done').length
}

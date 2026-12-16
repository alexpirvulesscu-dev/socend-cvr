// Lista de remedieri a unui job (0045, 0047: cvr_snags): ce mai e de reparat,
// unde, și dacă s-a rezolvat. Scrierile sunt optimiste: lista se schimbă pe
// loc, iar la eroare revine și anunță.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../components/Toast'

export interface Snag {
  id: string
  body: string
  location: string | null
  done: boolean
  done_at: string | null
  created_at: string
}

const COLS = 'id, body, location, done, done_at, created_at'

export function useSnags(projectId: string, jobId: string | null) {
  const [items, setItems] = useState<Snag[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('cvr_snags')
      .select(COLS)
      .eq('project_id', projectId)
      .eq('job_id', jobId ?? '00000000-0000-0000-0000-000000000000')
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

  async function add(body: string, location: string) {
    const { data, error } = await supabase
      .from('cvr_snags')
      .insert({ project_id: projectId, job_id: jobId, body: body.trim(), location: location.trim() || null })
      .select(COLS)
      .single()
    if (error) {
      toast(`Nu s-a salvat: ${error.message}`)
      return false
    }
    setItems((xs) => [...xs, data as Snag])
    return true
  }

  function toggle(s: Snag) {
    const next = { done: !s.done, done_at: s.done ? null : new Date().toISOString() }
    setItems((xs) => xs.map((x) => (x.id === s.id ? { ...x, ...next } : x)))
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

  return { items, loading, error, add, toggle, remove, reload: load }
}

/** Câte remedieri deschise are jobul (pentru butonul din pagină). */
export function openCount(items: Snag[]): number {
  return items.filter((s) => !s.done).length
}

// Lista de acces a nivelului Execuție (0057): emailurile care văd trackerele
// fără bani. O citește și o schimbă doar cine are acces la Comercial.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export interface Acces {
  email: string
  created_at: string
}

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

export function useAcces() {
  const [items, setItems] = useState<Acces[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('cvr_acces').select('email, created_at').order('created_at')
    if (error) return setError(msg(error))
    setError(null)
    setItems((data ?? []) as Acces[])
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  return { items, error, reload }
}

export async function addAcces(email: string): Promise<void> {
  const { error } = await supabase.from('cvr_acces').insert({ email: email.trim().toLowerCase() })
  if (error) {
    if (error.code === '23505') throw new Error('Emailul este deja în listă.')
    throw new Error(msg(error))
  }
}

export async function deleteAcces(email: string): Promise<void> {
  const { error } = await supabase.from('cvr_acces').delete().eq('email', email)
  if (error) throw new Error(msg(error))
}

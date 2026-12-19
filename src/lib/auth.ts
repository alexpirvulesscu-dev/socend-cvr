// Autentificare: sesiunea Supabase + rolul CVR al utilizatorului logat.
// Rolul vine EXCLUSIV din app_metadata (doar adminul o poate seta), exact ca
// funcția cvr_role() din RLS după 0015. user_metadata NU se mai citește:
// utilizatorul și-o poate rescrie singur, deci nu e o sursă de încredere.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type Role = 'admin' | 'finance' | 'site' | null

export function roleFromSession(session: Session | null): Role {
  if (!session) return null
  const raw = session.user.app_metadata?.role as string | undefined
  return raw === 'admin' || raw === 'finance' || raw === 'site' ? raw : null
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return { session, role: roleFromSession(session), loading }
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error ? error.message : null
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

/**
 * Cine poate edita proiectele și joburile (sugestia lui Alex, 18.12: „un singur
 * cont, al meu"). Doar butonul „Editează" ține cont de asta, nu baza de date.
 * Pe localhost și contul demo, pentru capturile de verificare.
 */
const EDITORI = ['alex.pirvulescu@socend-construct.com']
export const poateEdita = (email: string) =>
  EDITORI.includes(email.toLowerCase()) || (import.meta.env.DEV && email === 'admin@cvr.demo')

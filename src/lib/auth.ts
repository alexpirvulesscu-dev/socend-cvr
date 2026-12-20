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

// linkul din email are „type=recovery" în adresă; îl citim la pornire, înainte
// ca Supabase să curețe adresa (evenimentul poate veni înainte de ascultător)
const DIN_EMAIL_RESET =
  typeof window !== 'undefined' && /type=recovery/.test(window.location.hash + window.location.search)

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  // ai intrat din emailul „Am uitat parola": întâi alegi parola nouă
  const [recovery, setRecovery] = useState(DIN_EMAIL_RESET)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return { session, role: roleFromSession(session), loading, recovery, gataRecovery: () => setRecovery(false) }
}

/**
 * Nivelul celui logat, întrebat în bază (cvr_nivel, 0057): null cât se verifică,
 * 'fara' = contul nu are loc în CVR.
 */
export function useNivel(session: Session | null): 'complet' | 'executie' | 'fara' | null {
  const [n, setN] = useState<'complet' | 'executie' | 'fara' | null>(null)
  const uid = session?.user.id ?? null
  useEffect(() => {
    if (!uid) {
      setN(null)
      return
    }
    let viu = true
    setN(null)
    void supabase.rpc('cvr_nivel').then(({ data }) => {
      if (viu) setN(data === 'complet' || data === 'executie' ? data : 'fara')
    })
    return () => {
      viu = false
    }
  }, [uid])
  return n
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

/** „Am uitat parola": trimite emailul cu linkul care deschide aplicația. */
export async function trimiteResetare(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
  return error ? error.message : null
}

/** Parola nouă, după ce ai deschis linkul din email. */
export async function parolaNoua(password: string): Promise<string | null> {
  const { error } = await supabase.auth.updateUser({ password })
  return error ? error.message : null
}

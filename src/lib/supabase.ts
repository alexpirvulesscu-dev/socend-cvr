import { createClient } from '@supabase/supabase-js'
import { MESAJ_DOAR_CITIRE, getNivel } from './nivel'

// Clientul Supabase partajat de întreaga aplicație.
// URL-ul și cheia publică vin din .env.local (nu se comit în git).
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Lipsesc variabilele VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY din .env.local'
  )
}

// Nivelul Execuție doar citește: orice scriere în tabele e oprită aici, cu un
// mesaj limpede (baza de date o refuză oricum, dar o modificare refuzată de RLS
// nu dă eroare, deci ecranul ar părea că a salvat).
const pazit: typeof fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const scriere = method !== 'GET' && method !== 'HEAD'
  const tabele = url.includes('/rest/v1/') && !url.includes('/rest/v1/rpc/')
  const fisiere = url.includes('/storage/v1/object/') && !url.includes('/object/sign/')
  if (getNivel() === 'executie' && scriere && (tabele || fisiere)) {
    return Promise.resolve(
      new Response(JSON.stringify({ message: MESAJ_DOAR_CITIRE, code: '42501', details: null, hint: null }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })
    )
  }
  return fetch(input, init)
}

export const supabase = createClient(supabaseUrl, supabaseKey, { global: { fetch: pazit } })

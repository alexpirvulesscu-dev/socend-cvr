// Ecranul de login: email + parolă prin Supabase Auth.
// Clean Ledger: un singur card centrat, numele aplicației cu serif, câmpuri
// pe border-line-2 și butonul principal din sistem. Eroarea de autentificare
// apare ca bandă în linie (ErrorStrip), niciodată ca text roșu răzleț.
import { useState } from 'react'
import { parolaNoua, signIn, trimiteResetare } from '../lib/auth'
import { Card, ErrorStrip, PrimaryButton } from '../components/ui'

// câmpurile: contur line-2 în repaus, line-3 la hover, accent la focus.
// fără `outline-none` — inelul global de :focus-visible trebuie să rămână vizibil.
const inputCls =
  'w-full rounded-btn border border-line-2 bg-paper-0 px-3 py-2.5 text-row text-ink-1 transition-colors duration-[120ms] ease-std placeholder:text-ink-4 hover:border-line-3 focus:border-accent'
const labelCls = 'mb-1 block text-sub font-medium text-ink-3'

export function LoginView() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // „Am uitat parola": doar emailul, apoi mesajul că linkul a plecat
  const [uitat, setUitat] = useState(false)
  const [trimis, setTrimis] = useState(false)

  async function reset(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = await trimiteResetare(email.trim())
    setBusy(false)
    if (err) setError(`Nu s-a trimis emailul: ${err}`)
    else setTrimis(true)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = await signIn(email.trim(), password)
    if (err) {
      // mesaj prietenos în română, nu textul tehnic al API-ului
      setError('Email sau parolă greșite. Încearcă din nou.')
      setBusy(false)
    }
    // la succes, onAuthStateChange re-randează aplicația
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <img src="/logo-socend.png" alt="Socend Construct" className="h-14 w-auto" />
        <h1 className="mt-4 text-[clamp(24px,2.2vw,31px)] leading-none text-ink-1">Socend CVR</h1>
        <p className="mt-2 text-sub text-ink-3">
          <span className="font-semibold text-ink-1">CVR</span> · cost vs valoare pe proiecte
        </p>

        {uitat ? (
          <form onSubmit={reset} className="mt-6 space-y-3">
            {trimis ? (
              <p className="text-row text-ink-2">
                Ți-am trimis un email la <span className="font-semibold text-ink-1">{email.trim()}</span>. Deschide
                linkul din el pentru a alege o parolă nouă.
              </p>
            ) : (
              <>
                <div>
                  <label className={labelCls} htmlFor="email">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className={inputCls}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                {error && <ErrorStrip message={error} />}
                <PrimaryButton type="submit" disabled={busy || !email} className="w-full">
                  {busy ? 'Se trimite…' : 'Trimite linkul'}
                </PrimaryButton>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setUitat(false)
                setTrimis(false)
                setError(null)
              }}
              className="w-full text-center text-sub font-medium text-ink-3 hover:text-ink-1"
            >
              Înapoi la intrare
            </button>
          </form>
        ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          <div>
            <label className={labelCls} htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="password">
              Parolă
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <ErrorStrip message={error} />}
          <PrimaryButton type="submit" disabled={busy || !email || !password} className="w-full">
            {busy ? 'Se conectează…' : 'Intră în cont'}
          </PrimaryButton>
          <button
            type="button"
            onClick={() => {
              setUitat(true)
              setError(null)
            }}
            className="w-full text-center text-sub font-medium text-ink-3 hover:text-ink-1"
          >
            Am uitat parola
          </button>
        </form>
        )}
      </Card>
    </div>
  )
}

/** După linkul din email: alegi parola nouă, apoi intri în aplicație. */
export function ParolaNouaView({ onDone }: { onDone: () => void }) {
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ok = p1.length >= 8 && p1 === p2

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    setError(null)
    const err = await parolaNoua(p1)
    setBusy(false)
    if (err) setError(`Parola nu s-a schimbat: ${err}`)
    else onDone()
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <h1 className="text-[clamp(24px,2.2vw,31px)] leading-none text-ink-1">Parolă nouă</h1>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <div>
            <label className={labelCls} htmlFor="p1">
              Parola nouă (minimum 8 caractere)
            </label>
            <input id="p1" type="password" autoComplete="new-password" className={inputCls} value={p1} onChange={(e) => setP1(e.target.value)} />
          </div>
          <div>
            <label className={labelCls} htmlFor="p2">
              Scrie parola încă o dată
            </label>
            <input id="p2" type="password" autoComplete="new-password" className={inputCls} value={p2} onChange={(e) => setP2(e.target.value)} />
          </div>
          {p2 && p1 !== p2 && <ErrorStrip message="Cele două parole nu sunt la fel." />}
          {error && <ErrorStrip message={error} />}
          <PrimaryButton type="submit" disabled={busy || !ok} className="w-full">
            {busy ? 'Se salvează…' : 'Salvează parola'}
          </PrimaryButton>
        </form>
      </Card>
    </div>
  )
}

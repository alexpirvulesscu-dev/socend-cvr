// Secțiunea „Acces" din Comercial: cine are nivelul Execuție (vede trackerele,
// cantitățile și numele, fără prețuri, valori, oferte, situații sau comercial).
import { useState, type FormEvent } from 'react'
import { Card, DangerButton, EmptyState, ErrorStrip, PrimaryButton, Skeleton } from '../components/ui'
import { toast } from '../components/Toast'
import { addAcces, deleteAcces, useAcces } from '../data/acces'
import { dataRo } from '../lib/format'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ziua = (iso: string) => dataRo(new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }))

export function Acces() {
  const { items, error, reload } = useAcces()
  const [email, setEmail] = useState('')
  const [bad, setBad] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function adauga(e: FormEvent) {
    e.preventDefault()
    const v = email.trim().toLowerCase()
    if (!v) return setBad('Scrie emailul.')
    if (!EMAIL.test(v)) return setBad('Emailul nu este complet.')
    setBad(null)
    setBusy(true)
    try {
      await addAcces(v)
      setEmail('')
      await reload()
    } catch (err) {
      setBad(errMsg(err))
    }
    setBusy(false)
  }

  async function sterge(v: string) {
    try {
      await deleteAcces(v)
    } catch (err) {
      toast(`Nu s-a șters: ${errMsg(err)}`)
    }
    void reload()
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Card title="Nivel Execuție" subtitle="tracker, cantități și nume · fără prețuri și valori">
        <form onSubmit={(e) => void adauga(e)} className="flex flex-wrap items-start gap-2" noValidate>
          <div className="min-w-[220px] flex-1">
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setBad(null)
              }}
              placeholder="nume@firma.ro"
              aria-label="Email"
              aria-invalid={!!bad}
              className={`h-10 w-full rounded-btn border bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent ${bad ? 'border-neg' : 'border-line-2'}`}
            />
            {bad && (
              <p role="alert" className="mt-1 text-sub text-neg-pill">
                {bad}
              </p>
            )}
          </div>
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? 'Se salvează…' : 'Adaugă'}
          </PrimaryButton>
        </form>
      </Card>

      {error ? (
        <ErrorStrip message={`Lista nu s-a încărcat: ${error}`} onRetry={() => void reload()} />
      ) : items === null ? (
        <Card>
          <Skeleton className="h-16 w-full" />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState title="Nimeni încă" />
        </Card>
      ) : (
        <Card title={`Cu acces · ${items.length}`}>
          <ul className="divide-y divide-line-1">
            {items.map((a) => (
              <li key={a.email} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-row font-semibold text-ink-1">{a.email}</p>
                  <p className="text-sub text-ink-3">din {ziua(a.created_at)}</p>
                </div>
                <DangerButton label="Scoate" armedLabel="Sigur?" onConfirmed={() => void sterge(a.email)} className="!py-1.5" />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

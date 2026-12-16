// Lista de remedieri a proiectului: un rând = un lucru de reparat și locul lui.
// Cele deschise sus, cele rezolvate jos, tăiate. Bifa le mută dintr-o parte în alta.
import { useEffect, useState, type FormEvent } from 'react'
import { Card, EmptyState, ErrorStrip, Skeleton } from '../../components/ui'
import { dataRo } from '../../lib/format'
import type { Snag } from '../../data/snags'

const field =
  'h-10 w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'
const btnP =
  'h-10 rounded-btn bg-accent px-4 text-row font-semibold text-paper-0 hover:bg-accent-hover disabled:opacity-45'

/** Ziua (ora României) în care s-a bifat. */
const ziua = (ts: string) =>
  dataRo(new Date(ts).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }))

export interface RemedieriProps {
  items: Snag[]
  loading: boolean
  error: string | null
  add: (body: string, location: string) => Promise<boolean>
  toggle: (s: Snag) => void
  remove: (s: Snag) => void
  reload: () => void
}

export function Remedieri({ items, loading, error, add, toggle, remove, reload }: RemedieriProps) {
  const deschise = items.filter((s) => !s.done)
  const rezolvate = items
    .filter((s) => s.done)
    .sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))

  return (
    <div className="space-y-4">
      <Card>
        <Adauga add={add} />
      </Card>

      {error && <ErrorStrip message={`Lista nu s-a încărcat: ${error}`} onRetry={reload} />}

      {loading ? (
        <Card>
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : error ? null : items.length === 0 ? (
        <Card>
          <EmptyState title="Nicio remediere" />
        </Card>
      ) : (
        <>
          <Lista titlu="De rezolvat" items={deschise} toggle={toggle} remove={remove} />
          {rezolvate.length > 0 && (
            <Lista titlu="Rezolvate" items={rezolvate} toggle={toggle} remove={remove} />
          )}
        </>
      )}
    </div>
  )
}

function Adauga({ add }: { add: RemedieriProps['add'] }) {
  const [body, setBody] = useState('')
  const [loc, setLoc] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!body.trim() || busy) return
    setBusy(true)
    const ok = await add(body, loc)
    setBusy(false)
    if (ok) {
      setBody('')
      setLoc('')
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="flex min-w-[220px] flex-[2] flex-col gap-1 text-sub text-ink-3">
        Ce trebuie remediat
        <input value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} className={field} />
      </label>
      <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-sub text-ink-3">
        Unde
        <input value={loc} onChange={(e) => setLoc(e.target.value)} maxLength={120} className={field} />
      </label>
      <button type="submit" disabled={busy || !body.trim()} className={btnP}>
        Adaugă
      </button>
    </form>
  )
}

function Lista({
  titlu,
  items,
  toggle,
  remove,
}: {
  titlu: string
  items: Snag[]
  toggle: (s: Snag) => void
  remove: (s: Snag) => void
}) {
  return (
    <Card title={`${titlu} · ${items.length}`}>
      {items.length === 0 ? (
        <p className="px-5 pb-5 text-row text-ink-3">Totul e rezolvat.</p>
      ) : (
        <ul className="divide-y divide-line-1">
          {items.map((s) => (
            <Rand key={s.id} s={s} toggle={toggle} remove={remove} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function Rand({ s, toggle, remove }: { s: Snag; toggle: (s: Snag) => void; remove: (s: Snag) => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])

  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <button
        type="button"
        onClick={() => toggle(s)}
        aria-pressed={s.done}
        aria-label={s.done ? 'Redeschide remedierea' : 'Marchează rezolvat'}
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors duration-[120ms] ease-std ${
          s.done ? 'border-pos bg-pos text-paper-0' : 'border-line-3 text-transparent hover:border-pos hover:text-pos'
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
          <path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="min-w-0 flex-1">
        <p className={`text-row ${s.done ? 'text-ink-3 line-through' : 'text-ink-1'}`}>{s.body}</p>
        {(s.location || (s.done && s.done_at)) && (
          <p className="text-sub text-ink-3">
            {[s.location, s.done && s.done_at ? `rezolvat ${ziua(s.done_at)}` : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => (armed ? remove(s) : setArmed(true))}
        aria-label="Șterge remedierea"
        className={`shrink-0 rounded-btn px-2.5 py-1.5 text-row font-semibold transition-colors duration-[120ms] ease-std ${
          armed ? 'bg-neg text-paper-0' : 'text-ink-3 hover:bg-neg-bg hover:text-neg-pill'
        }`}
      >
        {armed ? 'Sigur?' : '✕'}
      </button>
    </li>
  )
}

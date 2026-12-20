// Fila „Listă de remedieri" a unui job (snagging list): la finalul jobului se
// trece tot ce mai e de reparat. Un rând = nume, descriere, locație și stare.
// Cele nefinalizate sus, cele finalizate jos.
import { useEffect, useState, type FormEvent } from 'react'
import { Card, EmptyState, ErrorStrip, Skeleton } from '../../components/ui'
import type { Snag, SnagSt } from '../../data/snags'

const field =
  'h-10 w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'
const btnP =
  'h-10 rounded-btn bg-accent px-4 text-row font-semibold text-paper-0 hover:bg-accent-hover disabled:opacity-45'
const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

const ST: { v: SnagSt; label: string; cls: string }[] = [
  { v: 'ns', label: 'Neînceput', cls: 'bg-segment text-ink-2' },
  { v: 'ip', label: 'În lucru', cls: 'bg-warn-bg text-warn-pill' },
  { v: 'done', label: 'Finalizat', cls: 'bg-pos-bg text-pos-pill' },
]

export interface RemedieriProps {
  items: Snag[]
  loading: boolean
  error: string | null
  add: (name: string, description: string, location: string) => Promise<boolean>
  setStatus: (s: Snag, st: SnagSt) => void
  remove: (s: Snag) => void
  reload: () => void
  /** nivelul Execuție: lista se vede, nu se schimbă */
  readOnly?: boolean
}

export function Remedieri({ items, loading, error, add, setStatus, remove, reload, readOnly = false }: RemedieriProps) {
  const rank = (s: Snag) => (s.status === 'done' ? 1 : 0)
  const list = [...items].sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at))
  const gata = items.filter((s) => s.status === 'done').length

  return (
    <div className="space-y-4">
      {!readOnly && (
        <Card>
          <Adauga add={add} />
        </Card>
      )}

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
        <Card title={`Remedieri · ${gata} din ${items.length} finalizate`}>
          <div className="-mx-2.5 overflow-x-auto">
            <table className="w-full min-w-[560px] text-row">
              <thead>
                <tr>
                  <th className={th}>Nume</th>
                  <th className={th}>Descriere</th>
                  <th className={th}>Locație</th>
                  <th className={th}>Stare</th>
                  <th className={th} />
                </tr>
              </thead>
              <tbody>
                {list.map((s) => (
                  <Rand key={s.id} s={s} setStatus={setStatus} remove={remove} readOnly={readOnly} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

function Adauga({ add }: { add: RemedieriProps['add'] }) {
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [loc, setLoc] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const ok = await add(name, desc, loc)
    setBusy(false)
    if (ok) {
      setName('')
      setDesc('')
      setLoc('')
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-sub text-ink-3">
        Nume
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={field} />
      </label>
      <label className="flex min-w-[220px] flex-[2] flex-col gap-1 text-sub text-ink-3">
        Descriere
        <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} className={field} />
      </label>
      <label className="flex min-w-[150px] flex-1 flex-col gap-1 text-sub text-ink-3">
        Locație
        <input value={loc} onChange={(e) => setLoc(e.target.value)} maxLength={120} className={field} />
      </label>
      <button type="submit" disabled={busy || !name.trim()} className={btnP}>
        Adaugă
      </button>
    </form>
  )
}

function Rand({ s, setStatus, remove, readOnly }: { s: Snag; setStatus: RemedieriProps['setStatus']; remove: (s: Snag) => void; readOnly: boolean }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  const st = ST.find((x) => x.v === s.status) ?? ST[0]

  return (
    <tr>
      <td className={`${td} font-semibold ${s.status === 'done' ? 'text-ink-3' : 'text-ink-1'}`}>{s.body}</td>
      <td className={`${td} text-ink-2`}>{s.description}</td>
      <td className={`${td} text-ink-2`}>{s.location}</td>
      <td className={td}>
        {readOnly ? (
          <span className={`inline-block rounded-full px-3 py-1 text-sub font-semibold ${st.cls}`}>{st.label}</span>
        ) : (
        <select
          value={s.status}
          onChange={(e) => setStatus(s, e.target.value as SnagSt)}
          aria-label={`Stare ${s.body}`}
          className={`rounded-full border-0 px-3 py-1 text-sub font-semibold ${st.cls}`}
        >
          {ST.map((x) => (
            <option key={x.v} value={x.v}>
              {x.label}
            </option>
          ))}
        </select>
        )}
      </td>
      <td className={`${td} text-right`}>
        {!readOnly && <button
          type="button"
          onClick={() => (armed ? remove(s) : setArmed(true))}
          aria-label={`Șterge ${s.body}`}
          className={`rounded-btn px-2.5 py-1.5 text-row font-semibold transition-colors duration-[120ms] ease-std ${
            armed ? 'bg-neg text-paper-0' : 'text-ink-3 hover:bg-neg-bg hover:text-neg-pill'
          }`}
        >
          {armed ? 'Sigur?' : '✕'}
        </button>}
      </td>
    </tr>
  )
}

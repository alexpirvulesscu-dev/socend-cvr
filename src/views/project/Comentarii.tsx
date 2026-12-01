// Comentariile unei porțiuni (trackerul pe traseu) sau ale unei zone (trackerul pe hartă).
import { useState } from 'react'
import { addSegNote, deleteSegNote, updateSegNote, type SegNote } from '../../data/tracker'
import { GhostButton, PrimaryButton } from '../../components/ui'
import { toast } from '../../components/Toast'

/** Data și ora unui comentariu, pe ora României: „24 nov. 2026, 18:42". */
function cand(iso: string): string {
  return new Date(iso).toLocaleString('ro-RO', {
    timeZone: 'Europe/Bucharest',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Comentariile unei porțiuni sau zone, ca discuțiile din Notion: scrii, Enter, iar data și ora se pun singure. */
export function Comentarii({
  trackerId,
  code,
  notes,
  onChange,
}: {
  trackerId: string
  /** porțiunea sau zona de care țin comentariile */
  code: string
  notes: SegNote[]
  onChange: (notes: SegNote[]) => void
}) {
  const list = notes
    .filter((n) => n.segment_code === code)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const [body, setBody] = useState('')
  const [edit, setEdit] = useState<{ id: string; body: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(`Nu s-a salvat: ${e instanceof Error ? e.message : ((e as { message?: string })?.message ?? e)}`)
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      if (!body.trim()) return
      const n = await addSegNote(trackerId, { segment_code: code, body: body.trim() })
      onChange([...notes, n])
      setBody('')
    })

  const saveEdit = () =>
    run(async () => {
      if (!edit) return
      if (!edit.body.trim()) return toast('Comentariul nu poate fi gol. Șterge-l dacă nu mai e bun.')
      const n = await updateSegNote(edit.id, edit.body.trim())
      onChange(notes.map((x) => (x.id === n.id ? n : x)))
      setEdit(null)
    })

  const remove = (n: SegNote) =>
    run(async () => {
      if (!window.confirm(`Ștergi comentariul din ${cand(n.created_at)}?`)) return
      await deleteSegNote(n.id)
      onChange(notes.filter((x) => x.id !== n.id))
    })

  const field =
    'w-full rounded-btn border border-transparent bg-transparent px-3 py-2 text-row text-ink-1 placeholder:text-ink-4 hover:border-line-2 focus:border-accent focus:bg-paper-0'
  const link = 'text-sub font-semibold text-ink-3 hover:text-ink-1'

  return (
    <div className="mt-4 border-t border-line-1 pt-4">
      <p className="mb-1 text-row font-semibold text-ink-1">Comentarii</p>
      <div className="flex items-center gap-2 border-b border-line-1 pb-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && void add()}
          placeholder="Adaugă un comentariu…"
          aria-label="Comentariu nou"
          className={field}
        />
        {body.trim() && (
          <button onClick={() => void add()} disabled={busy} className="shrink-0 rounded-full bg-info-fill px-3.5 py-1.5 text-sub font-semibold text-paper-0 disabled:opacity-50">
            Trimite
          </button>
        )}
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-line-1">
          {list.map((n) =>
            edit?.id === n.id ? (
              <li key={n.id} className="py-3">
                <textarea
                  value={edit.body}
                  onChange={(e) => setEdit({ ...edit, body: e.target.value })}
                  aria-label="Modifică comentariul"
                  autoFocus
                  className="min-h-[64px] w-full rounded-btn border border-line-2 bg-paper-0 p-3 text-row text-ink-1 focus:border-accent"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <PrimaryButton onClick={() => void saveEdit()} disabled={busy}>
                    Salvează
                  </PrimaryButton>
                  <GhostButton onClick={() => setEdit(null)}>Renunță</GhostButton>
                </div>
              </li>
            ) : (
              <li key={n.id} className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sub font-semibold text-ink-3">{cand(n.created_at)}</span>
                  <span className="flex gap-3">
                    <button onClick={() => setEdit({ id: n.id, body: n.body })} className={link}>
                      Modifică
                    </button>
                    <button onClick={() => void remove(n)} className={`${link} hover:!text-neg`}>
                      Șterge
                    </button>
                  </span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-row text-ink-1">{n.body}</p>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  )
}

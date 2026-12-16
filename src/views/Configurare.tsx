// „Proiect nou": doar numele și clientul. Joburile (cu valoarea și perioada lor)
// se adaugă din pagina proiectului, iar apoi trackerul fiecărui job.
import { useState, type FormEvent } from 'react'
import { createProject } from '../data/mutations'
import { BackLink, Card, ErrorStrip, GhostButton, PrimaryButton } from '../components/ui'
import { PageHeader } from '../components/Shell'

const inputCls =
  'w-full rounded-btn border border-line-2 bg-paper-0 px-3 py-2 text-row text-ink-1 transition-colors duration-[120ms] ease-std placeholder:text-ink-4 hover:border-line-3 focus:border-accent'
const labelCls = 'mb-1 block text-sub font-medium text-ink-3'

export function ConfigurareView({
  onDone,
  onCancel,
}: {
  /** id-ul proiectului creat, ca să se deschidă direct */
  onDone: (projectId: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [client, setClient] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ok = name.trim().length > 0 && client.trim().length > 0

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      const id = await createProject({
        name: name.trim(),
        client: client.trim(),
        billingMode: 'stadii_fizice',
        startDate: '',
        endDate: '',
        isSmall: false,
        jobs: [],
      })
      onDone(id)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-8 py-6 max-sm:px-4">
      <PageHeader title="Proiect nou" back={<BackLink label="Proiecte" onClick={onCancel} />} />
      <Card>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className={labelCls} htmlFor="p-name">
              Nume proiect
            </label>
            <input
              id="p-name"
              autoFocus
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ex. Termoficare Sector 4"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="p-client">
              Client
            </label>
            <input
              id="p-client"
              className={inputCls}
              value={client}
              onChange={(e) => setClient(e.target.value)}
              placeholder="ex. CMTEB"
            />
          </div>
          {error && <ErrorStrip message={`Eroare la salvare: ${error}`} />}
          <div className="flex justify-end gap-2">
            <GhostButton onClick={onCancel}>Renunță</GhostButton>
            <PrimaryButton type="submit" disabled={!ok || busy}>
              {busy ? 'Se salvează…' : 'Creează proiectul'}
            </PrimaryButton>
          </div>
        </form>
      </Card>
    </div>
  )
}

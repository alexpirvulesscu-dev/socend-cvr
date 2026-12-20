// Ofertele unui job sau ale tuturor proiectelor: lista de fișiere (Excel, PDF),
// cutia în care le tragi și ștergerea în doi pași. Aceeași listă stă în josul
// Sumarului unui job („Documente atașate") și în „Comercial".
import { useState } from 'react'
import { Card, DangerButton, EmptyState, ErrorStrip, Modal, NeutralPill, PrimaryButton, Skeleton } from '../components/ui'
import { DropZone } from '../components/DropZone'
import { toast } from '../components/Toast'
import { addOferte, deleteOferta, extOf, openOferta, type Oferta } from '../data/oferte'
import { dataRo, num } from '../lib/format'
import type { DocVechi } from './project/comun/JobFile'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const marime = (b: number | null) =>
  b === null ? '' : b >= 1024 * 1024 ? `${num(b / 1024 / 1024, 1)} MB` : `${num(Math.max(1, Math.round(b / 1024)))} KB`
const ziua = (iso: string) => dataRo(new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }))
const sarite = (names: string[]) =>
  toast(`Sărite (doar Excel sau PDF, până la 25 MB): ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` și încă ${names.length - 3}` : ''}`)

async function deschide(o: Oferta) {
  try {
    await openOferta(o)
  } catch (e) {
    toast(`Nu am putut deschide fișierul: ${errMsg(e)}`)
  }
}

/** Rândurile de fișiere. `eticheta` adaugă o pastilă lângă nume (jobul sau „Tot proiectul"). */
export function ListaOferte({
  items,
  reload,
  eticheta,
}: {
  items: Oferta[]
  reload: () => void
  eticheta?: (o: Oferta) => string | null
}) {
  async function sterge(o: Oferta) {
    try {
      await deleteOferta(o)
    } catch (e) {
      toast(`Nu s-a șters: ${errMsg(e)}`)
    }
    reload()
  }
  return (
    <ul className="divide-y divide-line-1">
      {items.map((o) => {
        const et = eticheta?.(o)
        return (
          <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="w-11 shrink-0 rounded-[6px] bg-pos-bg px-1.5 py-1 text-center text-meta font-bold uppercase text-pos-pill">
              {extOf(o.file_name) || 'fișier'}
            </span>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => void deschide(o)}
                title={o.file_name}
                className="block max-w-full truncate text-left text-row font-semibold text-info hover:underline active:opacity-70"
              >
                {o.file_name}
              </button>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sub text-ink-3">
                {[marime(o.size_bytes), ziua(o.created_at)].filter(Boolean).join(' · ')}
                {et && <NeutralPill>{et}</NeutralPill>}
              </p>
            </div>
            <DangerButton label="Șterge" armedLabel="Sigur?" onConfirmed={() => void sterge(o)} className="!py-1.5" />
          </li>
        )
      })}
    </ul>
  )
}

/** Cutia de urcare: fișierele urcă pe loc, pe proiectul și jobul date. */
function Urcare({ projectId, jobId, onDone }: { projectId: string; jobId: string | null; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  async function urca(files: File[]) {
    setBusy(true)
    try {
      await addOferte(projectId, jobId, files)
      toast(files.length === 1 ? 'Oferta a fost adăugată.' : `${files.length} oferte adăugate.`)
    } catch (e) {
      toast(errMsg(e))
    }
    setBusy(false)
    onDone()
  }
  return (
    <div className={busy ? 'pointer-events-none opacity-60' : ''} aria-busy={busy}>
      <DropZone fel="oferte" onFiles={(f) => void urca(f)} onSkipped={sarite} />
      {busy && <p className="mt-2 text-sub text-ink-3">Se urcă…</p>}
    </div>
  )
}

/** Cardul „Documente atașate" din josul Sumarului: ofertele jobului și cele puse pe tot proiectul. */
export function OferteJob({
  projectId,
  jobId,
  items,
  error,
  reload,
  vechi = [],
}: {
  projectId: string
  jobId: string
  items: Oferta[] | null
  error: string | null
  reload: () => void
  /** documente trecute doar cu numele în tracker, fără fișier */
  vechi?: DocVechi[]
}) {
  const ale = (items ?? []).filter((o) => o.project_id === projectId && (o.job_id === jobId || o.job_id === null))
  const n = ale.length + vechi.length
  return (
    <Card title={`Documente atașate${n ? ` · ${n}` : ''}`}>
      <div className="space-y-4">
        {error ? (
          <ErrorStrip message={`Documentele nu s-au încărcat: ${error}`} onRetry={reload} />
        ) : items === null ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          n > 0 && (
            <div>
              {ale.length > 0 && (
                <ListaOferte items={ale} reload={reload} eticheta={(o) => (o.job_id === null ? 'Tot proiectul' : null)} />
              )}
              {vechi.length > 0 && (
                <ul className={`divide-y divide-line-1 ${ale.length ? 'border-t border-line-1' : ''}`}>
                  {vechi.map((o) => (
                    <li key={o.fisier} className="flex items-center gap-3 py-2.5">
                      <span className="w-11 shrink-0 rounded-[6px] bg-pos-bg px-1.5 py-1 text-center text-meta font-bold uppercase text-pos-pill">
                        {o.tip ?? 'XLSX'}
                      </span>
                      <div className="min-w-0 flex-1 text-row">
                        <p className="truncate text-ink-1" title={o.fisier}>
                          <b className="font-semibold">{o.titlu ?? 'Ofertă'}</b> · {o.fisier}
                        </p>
                        <p className="text-sub text-ink-3">{o.ce}</p>
                      </div>
                      <NeutralPill>Fără fișier</NeutralPill>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        )}
        <Urcare projectId={projectId} jobId={jobId} onDone={reload} />
      </div>
    </Card>
  )
}

export interface ProiectOferte {
  id: string
  name: string
  client: string | null
  jobs: { id: string; name: string }[]
}

const camp = 'mt-1 block h-10 w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row font-normal text-ink-1 hover:border-line-3 focus:border-accent'

/** Secțiunea „Oferte" din Comercial: toate ofertele, pe proiecte. */
export function OferteComercial({
  projects,
  items,
  error,
  reload,
}: {
  projects: ProiectOferte[]
  items: Oferta[] | null
  error: string | null
  reload: () => void
}) {
  const [nou, setNou] = useState(false)
  if (error) return <ErrorStrip message={`Ofertele nu s-au încărcat: ${error}`} onRetry={reload} />
  if (items === null) return <Skeleton className="h-40 w-full" />
  const cu = projects.filter((p) => items.some((o) => o.project_id === p.id))
  const titlu = (p: ProiectOferte) => (p.client ? `${p.client} - ${p.name}` : p.name)
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <PrimaryButton onClick={() => setNou(true)}>+ Ofertă</PrimaryButton>
      </div>
      {cu.length === 0 ? (
        <Card>
          <EmptyState title="Nicio ofertă" />
        </Card>
      ) : (
        cu.map((p) => {
          const jobName = new Map(p.jobs.map((j) => [j.id, j.name]))
          return (
            <Card key={p.id} title={titlu(p)}>
              <ListaOferte
                items={items.filter((o) => o.project_id === p.id)}
                reload={reload}
                eticheta={(o) => (o.job_id ? (jobName.get(o.job_id) ?? null) : 'Tot proiectul')}
              />
            </Card>
          )
        })
      )}
      {nou && <OfertaNoua projects={projects} onClose={() => setNou(false)} onDone={reload} />}
    </div>
  )
}

function OfertaNoua({ projects, onClose, onDone }: { projects: ProiectOferte[]; onClose: () => void; onDone: () => void }) {
  const [pid, setPid] = useState('')
  const [jid, setJid] = useState('')
  const p = projects.find((x) => x.id === pid)
  return (
    <Modal title="Ofertă nouă" onClose={onClose}>
      <div className="space-y-3">
        <label className="block text-sub font-semibold text-ink-2">
          Proiect
          <select
            autoFocus
            value={pid}
            onChange={(e) => {
              setPid(e.target.value)
              setJid('')
            }}
            className={camp}
          >
            <option value="">Alege proiectul</option>
            {projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.client ? `${x.client} - ${x.name}` : x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sub font-semibold text-ink-2">
          Job
          <select value={jid} onChange={(e) => setJid(e.target.value)} disabled={!p} className={`${camp} disabled:opacity-50`}>
            <option value="">Tot proiectul</option>
            {(p?.jobs ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </label>
        {p ? (
          <Urcare
            projectId={p.id}
            jobId={jid || null}
            onDone={() => {
              onDone()
              onClose()
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => toast('Alege întâi proiectul.')}
            className="w-full rounded-card border-2 border-dashed border-line-3 bg-paper-1 px-4 py-7 text-center text-row font-semibold text-ink-3"
          >
            Trage aici fișierele
          </button>
        )}
      </div>
    </Modal>
  )
}

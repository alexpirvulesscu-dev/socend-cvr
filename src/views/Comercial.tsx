// Fila „Comercial": contractele, actele adiționale și NDA-urile cu partenerii
// (clienți și subcontractori). Fără contracte de muncă: acelea sunt în HR.
// Un card pe partener; sub fiecare contract, actele lui adiționale.
import { useMemo, useState } from 'react'
import type { ProjectWithKpis } from '../data/projects'
import { deleteDoc, deletePartner, openFile, saveDoc, savePartner, useComercial, type DocInput } from '../data/comercial'
import {
  DOC_LABEL,
  KIND_LABEL,
  SIGNED_LABEL,
  STAGE_LABEL,
  docName,
  groupByPartner,
  type ContractDoc,
  type DocType,
  type Partner,
  type PartnerKind,
  type Signed,
  type Stage,
} from '../domain/comercial'
import { Card, DangerButton, EmptyState, ErrorStrip, GhostButton, Modal, Pill, PrimaryButton, SegmentedControl, Skeleton } from '../components/ui'
import { PageHeader } from '../components/Shell'
import { toast } from '../components/Toast'
import { DASH, dataRo } from '../lib/format'

interface JobOption {
  id: string
  name: string
  project: string
}

const label = 'mb-1 block text-sub font-medium text-ink-3'
const input = 'w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ── Partener nou / modificare ────────────────────────────────────────────

function PartnerModal({ partner, hasDocs, onClose, onSaved }: { partner?: Partner; hasDocs: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(partner?.name ?? '')
  const [kind, setKind] = useState<PartnerKind>(partner?.kind ?? 'client')
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true)
    try {
      await fn()
      toast(ok, 'success')
      onSaved()
      onClose()
    } catch (e) {
      toast(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={partner ? 'Modifică partenerul' : 'Partener nou'} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label htmlFor="pt-nume" className={label}>
            Nume
          </label>
          <input id="pt-nume" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Numele firmei" className={`${input} h-10`} />
        </div>
        <div>
          <span className={label}>Tip</span>
          <SegmentedControl
            value={kind}
            onChange={setKind}
            options={[
              { value: 'client', label: 'Client' },
              { value: 'subcontractor', label: 'Subcontractor' },
            ]}
          />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <PrimaryButton
          disabled={busy}
          onClick={() => {
            if (!name.trim()) return toast('Scrie numele partenerului.')
            void run(() => savePartner({ id: partner?.id, name: name.trim(), kind }), 'Partener salvat')
          }}
        >
          Salvează
        </PrimaryButton>
        <GhostButton onClick={onClose}>Renunță</GhostButton>
        {partner && !hasDocs && (
          <DangerButton className="ml-auto" label="Șterge partenerul" onConfirmed={() => void run(() => deletePartner(partner.id), 'Partener șters')} />
        )}
      </div>
    </Modal>
  )
}

// ── Alegerea joburilor (mai multe) ───────────────────────────────────────

function JobPicker({ jobs, value, onChange }: { jobs: JobOption[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const shown = jobs.filter((j) => !needle || `${j.project} ${j.name}`.toLowerCase().includes(needle))
  const projects = [...new Set(shown.map((j) => j.project))]
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])

  return (
    <div className="rounded-btn border border-line-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Caută job sau proiect" className="h-9 w-full rounded-t-btn border-b border-line-1 bg-paper-0 px-3 text-row" />
      <div className="max-h-52 overflow-y-auto px-3 py-2">
        {projects.length === 0 && <p className="py-2 text-row text-ink-3">Niciun job găsit.</p>}
        {projects.map((p) => (
          <div key={p} className="mb-2">
            <p className="text-th font-semibold uppercase tracking-[0.07em] text-ink-3">{p}</p>
            {shown
              .filter((j) => j.project === p)
              .map((j) => (
                <label key={j.id} className="flex cursor-pointer items-center gap-2 py-1 text-row text-ink-1">
                  <input type="checkbox" checked={value.includes(j.id)} onChange={() => toggle(j.id)} className="h-4 w-4 accent-[var(--color-accent)]" />
                  {j.name}
                </label>
              ))}
          </div>
        ))}
      </div>
      <p className="border-t border-line-1 px-3 py-1.5 text-sub text-ink-3">
        {value.length === 0 ? 'Niciun job ales' : value.length === 1 ? 'Un job ales' : `${value.length} joburi alese`}
      </p>
    </div>
  )
}

// ── Document nou / modificare ────────────────────────────────────────────

function DocModal({
  doc,
  partnerId,
  partners,
  docs,
  jobs,
  onClose,
  onSaved,
}: {
  doc?: ContractDoc
  partnerId?: string
  partners: Partner[]
  docs: ContractDoc[]
  jobs: JobOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [f, setF] = useState<DocInput>(() => ({
    partner_id: doc?.partner_id ?? partnerId ?? '',
    parent_id: doc?.parent_id ?? null,
    doc_type: doc?.doc_type ?? 'contract',
    number: doc?.number ?? '',
    title: doc?.title ?? '',
    doc_date: doc?.doc_date ?? '',
    signed: doc?.signed ?? 'nesemnat',
    stage: doc?.stage ?? 'in_curs',
    job_ids: doc?.job_ids ?? [],
    notes: doc?.notes ?? '',
  }))
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof DocInput>(k: K, v: DocInput[K]) => setF((x) => ({ ...x, [k]: v }))

  const sorted = [...partners].sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  const baseContracts = docs.filter((d) => d.partner_id === f.partner_id && d.doc_type === 'contract' && d.id !== doc?.id)

  async function save() {
    if (!f.partner_id) return toast('Alege partenerul.')
    if (file && file.size > 25 * 1024 * 1024) return toast('Fișierul are peste 25 MB.')
    if (file && !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return toast('Doar PDF, JPG sau PNG.')
    const clean = (s: string | null) => (s && s.trim() ? s.trim() : null)
    const row: DocInput = {
      ...f,
      parent_id: f.doc_type === 'act_aditional' ? f.parent_id || null : null,
      number: clean(f.number),
      title: clean(f.title),
      doc_date: f.doc_date || null,
      notes: clean(f.notes),
    }
    setBusy(true)
    try {
      await saveDoc(row, { id: doc?.id, file, old: doc })
      toast('Document salvat', 'success')
      onSaved()
      onClose()
    } catch (e) {
      toast(errMsg(e))
      onSaved()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!doc) return
    setBusy(true)
    try {
      await deleteDoc(doc)
      toast('Document șters', 'success')
      onSaved()
      onClose()
    } catch (e) {
      toast(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={doc ? 'Modifică documentul' : 'Document nou'} onClose={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="dc-partener" className={label}>
            Partener
          </label>
          <select
            id="dc-partener"
            value={f.partner_id}
            onChange={(e) => setF((x) => ({ ...x, partner_id: e.target.value, parent_id: null }))}
            className={`${input} h-10`}
          >
            <option value="">Alege partenerul</option>
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({KIND_LABEL[p.kind]})
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <span className={label}>Tip document</span>
          <SegmentedControl<DocType>
            value={f.doc_type}
            onChange={(v) => set('doc_type', v)}
            options={(['contract', 'act_aditional', 'nda'] as DocType[]).map((v) => ({ value: v, label: DOC_LABEL[v] }))}
          />
        </div>
        {f.doc_type === 'act_aditional' && (
          <div className="sm:col-span-2">
            <label htmlFor="dc-baza" className={label}>
              La contractul
            </label>
            <select id="dc-baza" value={f.parent_id ?? ''} onChange={(e) => set('parent_id', e.target.value || null)} className={`${input} h-10`}>
              <option value="">Fără contract ales</option>
              {baseContracts.map((d) => (
                <option key={d.id} value={d.id}>
                  {docName(d)}
                  {d.doc_date ? ` (${dataRo(d.doc_date)})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="dc-nr" className={label}>
            Număr
          </label>
          <input id="dc-nr" value={f.number ?? ''} onChange={(e) => set('number', e.target.value)} placeholder="ex. 12/2026" className={`${input} h-10`} />
        </div>
        <div>
          <label htmlFor="dc-data" className={label}>
            Data
          </label>
          <input id="dc-data" type="date" value={f.doc_date ?? ''} onChange={(e) => set('doc_date', e.target.value)} className={`${input} h-10`} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dc-titlu" className={label}>
            Denumire (opțional)
          </label>
          <input id="dc-titlu" value={f.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="ex. Lucrări de construcții CHE Vidraru" className={`${input} h-10`} />
        </div>
        <div>
          <span className={label}>Semnat</span>
          <SegmentedControl<Signed>
            value={f.signed}
            onChange={(v) => set('signed', v)}
            options={[
              { value: 'nesemnat', label: 'Nesemnat' },
              { value: 'semnat', label: 'Semnat' },
            ]}
          />
        </div>
        <div>
          <span className={label}>Stadiu</span>
          <SegmentedControl<Stage>
            value={f.stage}
            onChange={(v) => set('stage', v)}
            options={[
              { value: 'in_curs', label: 'În curs' },
              { value: 'incheiat', label: 'Încheiat' },
            ]}
          />
          <p className="mt-1 text-sub text-ink-3">Încheiat = lucrarea gata, contractul terminat, plățile făcute.</p>
        </div>
        <div className="sm:col-span-2">
          <span className={label}>Joburi acoperite</span>
          <JobPicker jobs={jobs} value={f.job_ids} onChange={(v) => set('job_ids', v)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dc-note" className={label}>
            Note
          </label>
          <textarea id="dc-note" value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} className={`${input} min-h-[80px] py-2.5`} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dc-fisier" className={label}>
            Documentul semnat (PDF, JPG sau PNG, până la 25 MB)
          </label>
          {doc?.file_name && !file && (
            <p className="mb-1.5 text-row text-ink-2">
              Acum: <span className="font-semibold">{doc.file_name}</span>. Alege alt fișier pentru a-l înlocui.
            </p>
          )}
          <input
            id="dc-fisier"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-row text-ink-2 file:mr-3 file:rounded-btn file:border file:border-line-3 file:bg-paper-0 file:px-3 file:py-1.5 file:text-row file:font-semibold file:text-ink-2"
          />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <PrimaryButton onClick={() => void save()} disabled={busy}>
          {busy ? 'Se salvează…' : 'Salvează'}
        </PrimaryButton>
        <GhostButton onClick={onClose}>Renunță</GhostButton>
        {doc && <DangerButton className="ml-auto" label="Șterge documentul" onConfirmed={() => void remove()} />}
      </div>
    </Modal>
  )
}

// ── Ecranul ──────────────────────────────────────────────────────────────

function JobChips({ ids, byId }: { ids: string[]; byId: Map<string, JobOption> }) {
  const names = ids.map((id) => byId.get(id)?.name).filter((n): n is string => !!n)
  if (names.length === 0) return <span className="text-ink-4">{DASH}</span>
  const shown = names.slice(0, 2)
  return (
    <span className="flex flex-wrap gap-1" title={names.join('\n')}>
      {shown.map((n) => (
        <span key={n} className="rounded-full bg-segment px-2 py-0.5 text-pill font-medium text-ink-2">
          {n}
        </span>
      ))}
      {names.length > 2 && <span className="px-1 text-pill font-semibold text-ink-3">+{names.length - 2}</span>}
    </span>
  )
}

export function ComercialView({ projects }: { projects: ProjectWithKpis[] }) {
  const { partners, docs, error, reload } = useComercial()
  const [kind, setKind] = useState<PartnerKind | 'toti'>('toti')
  const [q, setQ] = useState('')
  const [docModal, setDocModal] = useState<{ doc?: ContractDoc; partnerId?: string } | null>(null)
  const [partnerModal, setPartnerModal] = useState<{ partner?: Partner } | null>(null)

  const jobs = useMemo<JobOption[]>(() => projects.flatMap((p) => p.jobs.map((j) => ({ id: j.id, name: j.name, project: p.name }))), [projects])
  const jobById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs])
  const groups = useMemo(() => (partners && docs ? groupByPartner(partners, docs, { kind, q }) : []), [partners, docs, kind, q])

  const th = 'px-4 py-2.5 text-left text-th font-semibold uppercase tracking-[0.07em] text-ink-3'
  const td = 'border-t border-line-1 px-4 py-3 align-top text-row'

  async function open(path: string) {
    try {
      await openFile(path)
    } catch (e) {
      toast(`Nu am putut deschide fișierul: ${errMsg(e)}`)
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8">
      <PageHeader
        title="Comercial"
        subtitle="Contracte, acte adiționale și NDA-uri cu clienții și subcontractorii"
        action={
          <div className="flex gap-2">
            <GhostButton onClick={() => setPartnerModal({})}>+ Partener</GhostButton>
            <PrimaryButton onClick={() => (partners?.length ? setDocModal({}) : toast('Adaugă întâi un partener.'))}>+ Document</PrimaryButton>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl
          value={kind}
          onChange={setKind}
          options={[
            { value: 'toti', label: 'Toți' },
            { value: 'client', label: 'Clienți' },
            { value: 'subcontractor', label: 'Subcontractori' },
          ]}
        />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Caută partener, număr, note" className={`${input} h-9 max-w-xs`} />
      </div>

      {error ? (
        <ErrorStrip message={`Nu am putut încărca documentele: ${error}`} onRetry={() => void reload()} />
      ) : !partners || !docs ? (
        <Skeleton className="h-64 w-full" />
      ) : groups.length === 0 ? (
        <Card>
          {partners.length === 0 ? (
            <EmptyState title="Niciun partener încă">Apasă „+ Partener” pentru a adăuga primul client sau subcontractor.</EmptyState>
          ) : (
            <EmptyState title="Nimic găsit">Schimbă filtrul sau căutarea.</EmptyState>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.partner.id} className="!p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 pt-4">
                <button onClick={() => setPartnerModal({ partner: g.partner })} className="flex items-center gap-2.5 text-left" title="Modifică partenerul">
                  <span className="text-card font-semibold text-ink-1 hover:underline">{g.partner.name}</span>
                  <Pill tone={g.partner.kind === 'client' ? 'info' : 'neutral'}>{KIND_LABEL[g.partner.kind]}</Pill>
                  {g.unsigned > 0 && <Pill tone="warn">{g.unsigned === 1 ? '1 nesemnat' : `${g.unsigned} nesemnate`}</Pill>}
                </button>
                <GhostButton className="!py-1.5" onClick={() => setDocModal({ partnerId: g.partner.id })}>
                  + Document
                </GhostButton>
              </div>
              {g.rows.length === 0 ? (
                <p className="border-t border-line-1 px-5 py-4 text-row text-ink-3">Niciun document încă.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] table-fixed border-separate border-spacing-0">
                    <thead>
                      <tr>
                        <th className={th}>Document</th>
                        <th className={`${th} w-[110px]`}>Data</th>
                        <th className={`${th} w-[190px]`}>Joburi</th>
                        <th className={`${th} w-[105px]`}>Semnat</th>
                        <th className={`${th} w-[105px]`}>Stadiu</th>
                        <th className={`${th} w-[180px]`}>Note</th>
                        <th className={`${th} w-[95px]`}>Fișier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map(({ doc: d, child }) => (
                        <tr key={d.id} onClick={() => setDocModal({ doc: d })} className="cursor-pointer hover:bg-paper-1">
                          <td className={`${td} font-semibold text-ink-1`}>
                            <span className={`flex gap-1.5 ${child ? 'pl-5 font-medium text-ink-2' : ''}`}>
                              {child && <span className="text-ink-4">↳</span>}
                              <span>{docName(d)}</span>
                            </span>
                          </td>
                          <td className={`${td} whitespace-nowrap tabular-nums text-ink-2`}>{d.doc_date ? dataRo(d.doc_date) : DASH}</td>
                          <td className={td}>
                            <JobChips ids={d.job_ids} byId={jobById} />
                          </td>
                          <td className={td}>
                            <Pill tone={d.signed === 'semnat' ? 'pos' : 'warn'}>{SIGNED_LABEL[d.signed]}</Pill>
                          </td>
                          <td className={td}>
                            <Pill tone={d.stage === 'incheiat' ? 'neutral' : 'info'}>{STAGE_LABEL[d.stage]}</Pill>
                          </td>
                          <td className={`${td} text-ink-2`}>
                            <span className="line-clamp-2 whitespace-pre-wrap" title={d.notes ?? undefined}>
                              {d.notes ?? <span className="text-ink-4">{DASH}</span>}
                            </span>
                          </td>
                          <td className={td}>
                            {d.file_path ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void open(d.file_path!)
                                }}
                                title={d.file_name ?? undefined}
                                className="font-semibold text-info hover:underline"
                              >
                                Deschide
                              </button>
                            ) : (
                              <span className="text-ink-4">{DASH}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {docModal && partners && docs && (
        <DocModal {...docModal} partners={partners} docs={docs} jobs={jobs} onClose={() => setDocModal(null)} onSaved={() => void reload()} />
      )}
      {partnerModal && (
        <PartnerModal
          partner={partnerModal.partner}
          hasDocs={!!partnerModal.partner && !!docs?.some((d) => d.partner_id === partnerModal.partner!.id)}
          onClose={() => setPartnerModal(null)}
          onSaved={() => void reload()}
        />
      )}
    </div>
  )
}

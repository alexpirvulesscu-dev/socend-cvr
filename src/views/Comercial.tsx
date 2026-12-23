// Fila „Comercial": contractele, actele adiționale și NDA-urile cu partenerii
// (clienți și subcontractori). Fără contracte de muncă: acelea sunt în HR.
// Un card pe partener; sub fiecare contract, actele lui adiționale.
import { useMemo, useState, type ReactNode } from 'react'
import { aplicaTinte, deleteDoc, deletePartner, openFile, saveDoc, savePartner, useComercial, type DocInput } from '../data/comercial'
import {
  DOC_LABEL,
  KIND_LABEL,
  SIGNED_LABEL,
  STAGE_LABEL,
  docName,
  groupByPartner,
  periodAlert,
  tinteDupaSalvare,
  effectiveEnd,
  execution,
  zileRo,
  type StoredFile,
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
import { DropZone } from '../components/DropZone'
import { useOferte } from '../data/oferte'
import { OferteComercial } from './Oferte'
import { Acces } from './Acces'
import { DASH, dataRo, lei, toNum } from '../lib/format'

const numRo = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2, useGrouping: false })

/** Ce știe Comercial despre un proiect CVR. */
interface ProjectOption {
  id: string
  name: string
  client: string | null
  jobs: { id: string; name: string; subcontractor?: string | null }[]
}

type Sectiune = 'contracte' | 'oferte' | 'acces'

const label = 'mb-1 block text-sub font-medium text-ink-3'
const input = 'w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function open(path: string) {
  try {
    await openFile(path)
  } catch (e) {
    toast(`Nu am putut deschide fișierul: ${errMsg(e)}`)
  }
}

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

// ── Document nou / modificare ────────────────────────────────────────────

function DocModal({
  doc,
  partnerId,
  partners,
  docs,
  projects,
  onClose,
  onSaved,
}: {
  doc?: ContractDoc
  partnerId?: string
  partners: Partner[]
  docs: ContractDoc[]
  projects: ProjectOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [f, setF] = useState<DocInput>(() => ({
    partner_id: doc?.partner_id ?? partnerId ?? '',
    parent_id: doc?.parent_id ?? null,
    project_id: doc?.project_id ?? null,
    doc_type: doc?.doc_type ?? 'contract',
    number: doc?.number ?? '',
    title: doc?.title ?? '',
    doc_date: doc?.doc_date ?? '',
    start_date: doc?.start_date ?? '',
    end_date: doc?.end_date ?? '',
    termen_zile: doc?.termen_zile ?? null,
    predare_date: doc?.predare_date ?? '',
    signed: doc?.signed ?? 'nesemnat',
    stage: doc?.stage ?? 'in_curs',
    job_ids: doc?.job_ids ?? [],
    valoare: doc?.valoare ?? null,
    garantie_pct: doc?.garantie_pct ?? null,
    notes: doc?.notes ?? '',
  }))
  const [valoare, setValoare] = useState(doc?.valoare != null ? numRo(Number(doc.valoare)) : '')
  const [garantie, setGarantie] = useState(doc?.garantie_pct != null ? String(Number(doc.garantie_pct)).replace('.', ',') : '')
  const numarOk = (s: string) => /^[\d.,\s]*$/.test(s)
  const valNum = valoare.trim() ? toNum(valoare) : null
  const garNum = garantie.trim() ? toNum(garantie) : null
  const valOk = numarOk(valoare) && (valNum === null || valNum >= 0)
  const garOk = numarOk(garantie) && (garNum === null || (garNum >= 0 && garNum <= 100))
  const joburi = projects.find((p) => p.id === f.project_id)?.jobs ?? []
  const [termen, setTermen] = useState(doc?.termen_zile ? String(doc.termen_zile) : '')
  // fișierele: cele salvate care rămân, cele scoase și cele noi de urcat
  const [keep, setKeep] = useState<StoredFile[]>(() => doc?.files ?? [])
  const [add, setAdd] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const termenNum = /^\d+$/.test(termen.trim()) && Number(termen.trim()) > 0 ? Number(termen.trim()) : null
  const ex = execution({ termen_zile: termenNum, predare_date: f.predare_date || null }, f.end_date || null)
  const set = <K extends keyof DocInput>(k: K, v: DocInput[K]) => setF((x) => ({ ...x, [k]: v }))

  const sorted = [...partners].sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  const baseContracts = docs.filter((d) => d.partner_id === f.partner_id && d.doc_type === 'contract' && d.id !== doc?.id)

  async function save() {
    if (!f.partner_id) return toast('Alege partenerul.')
    if (f.start_date && f.end_date && f.end_date < f.start_date) return toast('Data de sfârșit e înaintea datei de început.')
    if (termen.trim() && !termenNum) return toast('Termenul de execuție se scrie în zile, ca număr întreg.')
    if (!valOk) return toast('Valoarea se scrie ca număr, în lei.')
    if (!garOk) return toast('Garanția e un procent între 0 și 100.')
    const clean = (s: string | null) => (s && s.trim() ? s.trim() : null)
    const row: DocInput = {
      ...f,
      parent_id: f.doc_type === 'act_aditional' ? f.parent_id || null : null,
      number: clean(f.number),
      title: clean(f.title),
      doc_date: f.doc_date || null,
      start_date: f.start_date || null,
      end_date: f.end_date || null,
      termen_zile: termenNum,
      predare_date: f.predare_date || null,
      job_ids: f.job_ids.filter((id) => joburi.some((j) => j.id === id)),
      valoare: valNum,
      garantie_pct: garNum,
      notes: clean(f.notes),
    }
    setBusy(true)
    try {
      const id = await saveDoc(row, {
        id: doc?.id,
        keep,
        add,
        remove: (doc?.files ?? []).filter((x) => !keep.some((k) => k.path === x.path)),
      })
      // garanția și numărul de contract ajung pe joburi, în „Situații de lucrări"
      const salvat = { ...(doc ?? { file_path: null, file_name: null, files: [] }), ...row, id } as ContractDoc
      await aplicaTinte(tinteDupaSalvare(id, [...docs.filter((d) => d.id !== id), salvat], partners, projects))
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
          <label htmlFor="dc-proiect" className={label}>
            Proiect
          </label>
          <select id="dc-proiect" value={f.project_id ?? ''} onChange={(e) => set('project_id', e.target.value || null)} className={`${input} h-10`}>
            <option value="">Fără proiect (ex. contract-cadru)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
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
                  {d.start_date ? ` (${dataRo(d.start_date)})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="sm:col-span-2">
          <label htmlFor="dc-nr" className={label}>
            Număr
          </label>
          <input id="dc-nr" value={f.number ?? ''} onChange={(e) => set('number', e.target.value)} placeholder="ex. 12/2026" className={`${input} h-10`} />
        </div>
        <div>
          <label htmlFor="dc-start" className={label}>
            Început
          </label>
          <input id="dc-start" type="date" value={f.start_date ?? ''} onChange={(e) => set('start_date', e.target.value)} className={`${input} h-10`} />
        </div>
        <div>
          <label htmlFor="dc-end" className={label}>
            Sfârșit
          </label>
          <input id="dc-end" type="date" value={f.end_date ?? ''} onChange={(e) => set('end_date', e.target.value)} className={`${input} h-10`} />
          {f.doc_type === 'act_aditional' && (
            <p className="mt-1 text-sub text-ink-3">Dacă actul e semnat și se termină mai târziu, prelungește contractul.</p>
          )}
        </div>
        <div>
          <label htmlFor="dc-termen" className={label}>
            Termen de execuție (zile)
          </label>
          <input
            id="dc-termen"
            inputMode="numeric"
            value={termen}
            onChange={(e) => setTermen(e.target.value)}
            placeholder="ex. 30"
            className={`${input} h-10 tabular-nums`}
          />
          <p className="mt-1 text-sub text-ink-3">Se numără de la predarea șantierului.</p>
        </div>
        <div>
          <label htmlFor="dc-predare" className={label}>
            Predare șantier (când o primim)
          </label>
          <input
            id="dc-predare"
            type="date"
            value={f.predare_date ?? ''}
            onChange={(e) => set('predare_date', e.target.value)}
            className={`${input} h-10`}
          />
        </div>
        {termenNum && f.end_date && (
          <div className="sm:col-span-2">
            {ex.finish ? (
              <p className={`rounded-chip px-3 py-2 text-row ${ex.outside ? 'bg-neg-bg text-neg-pill' : 'bg-pos-bg text-pos-pill'}`}>
                Lucrarea se termină pe <span className="font-semibold">{dataRo(ex.finish)}</span>
                {ex.outside ? ', după sfârșitul contractului. E nevoie de un act adițional.' : ', în contract.'}
              </p>
            ) : (
              <p className="rounded-chip bg-segment px-3 py-2 text-row text-ink-2">
                Șantierul trebuie predat până pe <span className="font-semibold">{dataRo(ex.latestHandover!)}</span> pentru ca cele {zileRo(termenNum)} să încapă în contract.
              </p>
            )}
          </div>
        )}
        {f.doc_type !== 'nda' && (
          <>
            <div>
              <label htmlFor="dc-valoare" className={label}>
                Valoare (lei, fără TVA)
              </label>
              <input
                id="dc-valoare"
                inputMode="decimal"
                value={valoare}
                onChange={(e) => setValoare(e.target.value)}
                aria-invalid={!valOk}
                className={`${input} h-10 tabular-nums ${valOk ? '' : '!border-neg'}`}
              />
              {!valOk && (
                <p role="alert" className="mt-1 text-sub text-neg">
                  Doar cifre, în lei.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="dc-garantie" className={label}>
                Garanție (%)
              </label>
              <input
                id="dc-garantie"
                inputMode="decimal"
                value={garantie}
                onChange={(e) => setGarantie(e.target.value)}
                aria-invalid={!garOk}
                className={`${input} h-10 tabular-nums ${garOk ? '' : '!border-neg'}`}
              />
              {!garOk && (
                <p role="alert" className="mt-1 text-sub text-neg">
                  Între 0 și 100.
                </p>
              )}
            </div>
            {joburi.length > 0 && (
              <fieldset className="sm:col-span-2">
                <legend className={label}>Joburi</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {joburi.map((j) => (
                    <label key={j.id} className="flex min-h-7 cursor-pointer items-center gap-2 text-row text-ink-1">
                      <input
                        type="checkbox"
                        checked={f.job_ids.includes(j.id)}
                        onChange={(e) => set('job_ids', e.target.checked ? [...f.job_ids, j.id] : f.job_ids.filter((x) => x !== j.id))}
                        className="h-4 w-4 accent-[var(--color-accent)]"
                      />
                      {j.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </>
        )}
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
          <label htmlFor="dc-note" className={label}>
            Note
          </label>
          <textarea id="dc-note" value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} className={`${input} min-h-[80px] py-2.5`} />
        </div>
        <div className="sm:col-span-2">
          <span className={label}>Documente semnate</span>
          {(keep.length > 0 || add.length > 0) && (
            <ul className="mb-2 divide-y divide-line-1 rounded-btn border border-line-2">
              {keep.map((k) => (
                <li key={k.path} className="flex items-center gap-2 px-3 py-2 text-row">
                  <span className="min-w-0 flex-1 truncate text-ink-1">{k.name}</span>
                  <button type="button" onClick={() => void open(k.path)} className="font-semibold text-info hover:underline">
                    Deschide
                  </button>
                  <button type="button" aria-label={`Scoate ${k.name}`} onClick={() => setKeep(keep.filter((x) => x !== k))} className="px-1 text-ink-3 hover:text-neg-pill">
                    ✕
                  </button>
                </li>
              ))}
              {add.map((a, i) => (
                <li key={`${a.name}-${i}`} className="flex items-center gap-2 px-3 py-2 text-row">
                  <span className="min-w-0 flex-1 truncate text-ink-1">{a.name}</span>
                  <span className="text-sub text-ink-3">se urcă la salvare</span>
                  <button type="button" aria-label={`Scoate ${a.name}`} onClick={() => setAdd(add.filter((x) => x !== a))} className="px-1 text-ink-3 hover:text-neg-pill">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <DropZone
            onFiles={(fs) => setAdd((cur) => [...cur, ...fs])}
            onSkipped={(names) => toast(`Sărite (doar PDF, JPG, PNG, până la 25 MB): ${names.slice(0, 5).join(', ')}${names.length > 5 ? ` și încă ${names.length - 5}` : ''}`)}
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

function Fisiere({ d }: { d: ContractDoc }) {
  const files = d.files ?? []
  if (files.length === 0) return <span className="text-ink-4">{DASH}</span>
  return (
    <span className="flex flex-col items-start gap-0.5">
      {files.slice(0, 2).map((f) => (
        <button
          key={f.path}
          onClick={(e) => {
            e.stopPropagation()
            void open(f.path)
          }}
          title={f.name}
          className="max-w-full truncate text-left font-semibold text-info hover:underline"
        >
          {f.name}
        </button>
      ))}
      {files.length > 2 && <span className="text-sub text-ink-3">și încă {files.length - 2}</span>}
    </span>
  )
}

function Perioada({ d, all, today }: { d: ContractDoc; all: ContractDoc[]; today: string }) {
  const alert = periodAlert(d, all, today)
  const end = d.doc_type === 'act_aditional' ? d.end_date : effectiveEnd(d, all)
  const ex = execution(d, end)
  if (!d.start_date && !d.end_date && !d.termen_zile) return <span className="text-ink-4">{DASH}</span>
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="whitespace-nowrap tabular-nums text-ink-2">
        {d.start_date ? dataRo(d.start_date) : '…'} → {d.end_date ? dataRo(d.end_date) : '…'}
      </span>
      {d.termen_zile && (
        <span className="text-sub text-ink-3">
          {zileRo(d.termen_zile)} de la predare
          {ex.finish ? ` · gata pe ${dataRo(ex.finish)}` : ex.latestHandover ? ` · predare până pe ${dataRo(ex.latestHandover)}` : ''}
        </span>
      )}
      {alert && (
        <span title={alert.detail}>
          <Pill tone={alert.tone}>{alert.text}</Pill>
        </span>
      )}
    </span>
  )
}

/** Comercial: contractele, ofertele și lista de acces a nivelului Execuție. */
export function ComercialView({
  projects,
  start,
  onProject,
}: {
  projects: ProjectOption[]
  /** venit de pe pagina unui proiect: doar documentele lui */
  start?: { projectId: string } | null
  onProject?: (projectId: string) => void
}) {
  const [sec, setSec] = useState<Sectiune>('contracte')
  const oferte = useOferte()
  const tabs = (
    <SegmentedControl<Sectiune>
      value={sec}
      onChange={setSec}
      className="mb-4"
      options={[
        { value: 'contracte', label: 'Contracte' },
        { value: 'oferte', label: `Oferte${oferte.items?.length ? ` · ${oferte.items.length}` : ''}` },
        { value: 'acces', label: 'Acces' },
      ]}
    />
  )
  if (sec === 'contracte') return <Contracte projects={projects} tabs={tabs} start={start} onProject={onProject} />
  return (
    <div className="px-4 py-6 sm:px-8">
      <PageHeader title="Comercial" />
      <div>{tabs}</div>
      {sec === 'oferte' ? (
        <OferteComercial projects={projects} items={oferte.items} error={oferte.error} reload={() => void oferte.reload()} />
      ) : (
        <Acces />
      )}
    </div>
  )
}

function Contracte({
  projects,
  tabs,
  start,
  onProject,
}: {
  projects: ProjectOption[]
  tabs: ReactNode
  start?: { projectId: string } | null
  onProject?: (projectId: string) => void
}) {
  const { partners, docs, error, reload } = useComercial()
  const [kind, setKind] = useState<PartnerKind | 'toti'>('toti')
  const [q, setQ] = useState('')
  const [doarProiect, setDoarProiect] = useState<string | null>(start?.projectId ?? null)
  const [docModal, setDocModal] = useState<{ doc?: ContractDoc; partnerId?: string } | null>(null)
  const [partnerModal, setPartnerModal] = useState<{ partner?: Partner } | null>(null)

  // ziua de azi pe ora României (todayIso din projects folosește UTC)
  const projectList = useMemo(() => [...projects].sort((a, b) => a.name.localeCompare(b.name, 'ro')), [projects])
  const projectName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' })
  const groups = useMemo(() => {
    if (!partners || !docs) return []
    if (!doarProiect) return groupByPartner(partners, docs, { kind, q })
    // doar documentele proiectului; partenerii fără niciunul dispar
    const ale = docs.filter((d) => d.project_id === doarProiect)
    const cu = new Set(ale.map((d) => d.partner_id))
    return groupByPartner(partners.filter((p) => cu.has(p.id)), ale, { kind, q })
  }, [partners, docs, kind, q, doarProiect])

  const th = 'px-4 py-2.5 text-left text-th font-semibold uppercase tracking-[0.07em] text-ink-3'
  const td = 'border-t border-line-1 px-4 py-3 align-top text-row'

  return (
    <div className="px-4 py-6 sm:px-8">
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

      <div>{tabs}</div>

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
        {doarProiect && (
          <button
            type="button"
            onClick={() => setDoarProiect(null)}
            className="inline-flex min-h-9 items-center gap-2 rounded-full bg-segment px-3 text-row font-semibold text-ink-1 transition-colors duration-[120ms] ease-std hover:bg-line-2 active:scale-[0.98]"
          >
            Proiect: {projectName.get(doarProiect) ?? DASH}
            <span aria-hidden>✕</span>
            <span className="sr-only">Arată toate proiectele</span>
          </button>
        )}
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
                  {g.unsigned > 0 && <Pill tone="neg">{g.unsigned === 1 ? '1 nesemnat' : `${g.unsigned} nesemnate`}</Pill>}
                </button>
                <GhostButton className="!py-1.5" onClick={() => setDocModal({ partnerId: g.partner.id })}>
                  + Document
                </GhostButton>
              </div>
              {g.rows.length === 0 ? (
                <p className="border-t border-line-1 px-5 py-4 text-row text-ink-3">Niciun document încă.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0">
                    <thead>
                      <tr>
                        <th className={`${th} w-[22%]`}>Document</th>
                        <th className={`${th} w-[13%]`}>Proiect</th>
                        <th className={`${th} w-[17%]`}>Perioadă</th>
                        <th className={`${th} w-[8%]`}>Semnat</th>
                        <th className={`${th} w-[8%]`}>Stadiu</th>
                        <th className={`${th} w-[16%]`}>Note</th>
                        <th className={`${th} w-[16%]`}>Fișiere</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map(({ doc: d, child }) => (
                        <tr key={d.id} onClick={() => setDocModal({ doc: d })} className="cursor-pointer hover:bg-paper-1">
                          <td className={`${td} font-semibold text-ink-1`}>
                            <span className={`flex gap-1.5 ${child ? 'pl-5 font-medium text-ink-2' : ''}`}>
                              {child && <span className="text-ink-4">↳</span>}
                              <span>
                                {docName(d)}
                                {(d.valoare != null || d.garantie_pct != null) && (
                                  <span className="mt-0.5 block text-sub font-normal tabular-nums text-ink-3">
                                    {[d.valoare != null ? lei(Number(d.valoare)) : null, d.garantie_pct != null ? `garanție ${String(Number(d.garantie_pct)).replace('.', ',')}%` : null]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                )}
                              </span>
                            </span>
                          </td>
                          <td className={`${td} text-ink-2`}>
                            {d.project_id && projectName.get(d.project_id) ? (
                              onProject ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onProject(d.project_id!)
                                  }}
                                  className="rounded-chip text-left font-semibold text-accent-ink hover:underline active:opacity-70"
                                >
                                  {projectName.get(d.project_id)}
                                </button>
                              ) : (
                                projectName.get(d.project_id)
                              )
                            ) : (
                              <span className="text-ink-4">{DASH}</span>
                            )}
                          </td>
                          <td className={td}>
                            <Perioada d={d} all={docs} today={today} />
                          </td>
                          <td className={td}>
                            <Pill tone={d.signed === 'semnat' ? 'pos' : 'neg'}>{SIGNED_LABEL[d.signed]}</Pill>
                          </td>
                          <td className={td}>
                            <Pill tone={d.stage === 'incheiat' ? 'pos' : 'info'}>{STAGE_LABEL[d.stage]}</Pill>
                          </td>
                          <td className={`${td} text-ink-2`}>
                            <span className="line-clamp-2 whitespace-pre-wrap" title={d.notes ?? undefined}>
                              {d.notes ?? <span className="text-ink-4">{DASH}</span>}
                            </span>
                          </td>
                          <td className={td}>
                            <Fisiere d={d} />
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
        <DocModal {...docModal} partners={partners} docs={docs} projects={projectList} onClose={() => setDocModal(null)} onSaved={() => void reload()} />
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

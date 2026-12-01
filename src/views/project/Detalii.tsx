// Cardurile de detaliu ale unui proiect — folosite în pagina proiectului
// (sub-tabul „Prezentare"), câte unul pentru nivelul selectat în arbore:
//  - proiect: date, client, flux facturare, costuri P&L, finalizare/ștergere
//  - job: date, buget vs cost (buget editabil), costuri înregistrate, cronologic
//  - task: livrabile cu TOATE celulele editabile, țintă de efort, status
// Toate salvările sunt optimiste (patch local → persist → revert+toast la eroare).
import { useMemo, useState } from 'react'
import {
  COST_CATEGORIES,
  COST_CATEGORY_LABELS,
  jobTargetInvoiceDate,
  type CostCategory,
  type JobWithKpis,
  type ProjectWithKpis,
  type TaskRow,
} from '../../data/projects'
import {
  addCostEntry,
  addDeliverable,
  deleteCostEntry,
  deleteDeliverable,
  deleteJob,
  deleteProject,
  deleteTask,
  fetchProjectUsage,
  duplicateJob,
  duplicateTask,
  setProjectActive,
  setTaskStatus,
  updateDeliverable,
  updateJob,
  updateJobBilling,
  updateJobTargetInvoiceDate,
  updateJobBudget,
  updateProject,
  updateProjectRetention,
  updateTask,
  updateTaskDates,
  updateTaskInvoiceDate,
} from '../../data/mutations'
import { useTaskManDays } from '../../data/cronologic'
import {
  deliverablePct,
  effortKpis,
  scheduleColor,
  taskPct,
  type BillingInput,
} from '../../domain/kpi'
import { DASH, dataRo, lei, num, pct, toNum, zile } from '../../lib/format'
import { TARIF_ORA, manDaysToHours, planOfJob, planOfProject } from '../../data/labour'
import { labourVerdict } from '../../domain/labour'
import { hasUsage, usageLines, type ProjectUsage } from '../../domain/projectUsage'
import {
  Card,
  DangerButton,
  MenuActions,
  EmptyState,
  GhostButton,
  Modal,
  NeutralPill,
  PrimaryButton,
  ProgressBar,
  StatusPill,
  TableHead,
  TableRow,
  scheduleText,
  toneOf,
  toneText,
  type Tone,
} from '../../components/ui'
import { InlineEdit } from '../../components/InlineEdit'
import { toast } from '../../components/Toast'
import type { Selection } from '../../lib/selection'
import type { Save } from '../../data/save'

/** Câmpurile din formularul „adaugă" — singurele input-uri crescute în casă. */
const addInputCls =
  'w-full rounded-btn border border-line-2 bg-paper-0 px-2.5 py-2 text-row text-ink-1 placeholder:text-ink-4 transition-colors duration-[120ms] ease-std hover:border-line-3 focus:border-accent'

/** Numele unei entități în capul cardului de detaliu (proiect / job / task). */
const entityTitleCls = 'text-stat-sm font-bold leading-tight tracking-[-0.01em] text-ink-1'

/**
 * Eticheta mică de deasupra unui câmp inline. Deliberat NU e uppercase: literele
 * mari rămân doar pentru capetele de coloană și banda KPI — când totul strigă,
 * nimic nu se mai aude.
 */
/**
 * Aceeași linie de ore la toate cele trei niveluri: cât s-a lucrat din cât s-a
 * alocat. Bara e mută când nu există plan — orele lucrate se văd oricum, fiindcă
 * repartiția pe proiect e la fel de validă ca cea pe task.
 */
export function OreLine({
  spent,
  plan,
  className = '',
}: {
  spent: number
  plan: number
  className?: string
}) {
  const v = labourVerdict(plan, spent)
  const tone: Tone =
    v === 'peste_plan' ? 'neg' : v === 'aproape' ? 'warn' : v === 'sub_plan' ? 'pos' : 'neutral'
  return (
    <div className={`border-t border-line-2 pt-3 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sub text-ink-3">Ore lucrate din alocate</span>
        <span className="text-row tabular-nums">
          <span className="font-bold text-ink-1">{num(spent)}</span>
          <span className="text-ink-3"> din {plan > 0 ? num(plan) : '—'} ore</span>
          {plan > 0 && (
            <span className={`font-medium ${toneText(tone)}`}> · {pct(spent / plan)}</span>
          )}
        </span>
      </div>
      {plan > 0 && (
        <ProgressBar
          className="mt-2"
          donePct={Math.min(spent / plan, 1)}
          tone={tone}
          title={`${num(spent)} din ${num(plan)} ore`}
        />
      )}
      {plan === 0 && (
        <p className="mt-1 text-sub text-ink-3">
          Fără ore alocate — pune un număr în fila Manoperă ca să apară comparația.
        </p>
      )}
    </div>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="block text-sub text-ink-3">{children}</span>
}

/** Valoarea unui câmp de detaliu (data, sumă, verdict) — un rând de tabel. */
function FieldValue({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  return <span className={`text-row text-ink-1 ${className}`}>{children}</span>
}

// ── Detaliu · PROIECT ────────────────────────────────────────────────────

/** Etichetele fluxului de facturare — „Situație probată" e primul pas (nu „Executat",
 *  care se confunda cu „lucrări executate" = EV). */
const BILLING_STEPS: { key: keyof BillingInput; label: string }[] = [
  { key: 'depus', label: 'Situație probată' },
  { key: 'certificat', label: 'Certificat' },
  { key: 'facturat', label: 'Facturat' },
  { key: 'incasat', label: 'Încasat' },
]

/** Fluxul de facturare al PROIECTULUI — doar citire: e suma situațiilor joburilor. */
function FluxFacturareProiect({ p }: { p: ProjectWithKpis }) {
  const b = p.billing
  const facturat = p.jobs.filter((j) => j.kpis.billing.facturat > 0).length
  return (
    <Card
      title="Flux facturare client"
      subtitle="Totalul situațiilor de lucrări · se editează pe fiecare job."
    >
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {BILLING_STEPS.map((s, i) => (
          <div key={s.key} className="flex items-start gap-2">
            {i > 0 && (
              <span aria-hidden className="mt-1 hidden text-ink-4 xl:block">
                →
              </span>
            )}
            <div>
              <FieldLabel>{s.label}</FieldLabel>
              <span className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">
                {lei(b[s.key])}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 border-t border-line-2 pt-3 text-row text-ink-2">
        {p.kpis.wip > 0 ? (
          <>
            Construit dar nefacturat (WIP):{' '}
            <strong className="font-bold tabular-nums text-ink-1">
              {lei(Math.round(p.kpis.wip))}
            </strong>
            {facturat > 0 ? ` · ${facturat} din ${p.jobs.length} joburi au situații` : ''}
          </>
        ) : (
          'Situațiile se completează pe fiecare job (selectează un job din stânga).'
        )}
      </p>
    </Card>
  )
}

/** Situația de lucrări a UNUI job — aici se editează cele 4 valori. */
function SituatieJob({ job, save }: { job: JobWithKpis; save: Save }) {
  const b = job.kpis.billing
  const billRow = Array.isArray(job.cvr_job_billing) ? job.cvr_job_billing[0] : job.cvr_job_billing
  const dataFacturii = billRow?.data_facturii ?? null
  function saveStep(key: keyof BillingInput, raw: string) {
    const v = toNum(raw)
    save(
      { kind: 'billing', id: job.id, patch: { [key]: v } },
      { kind: 'billing', id: job.id, patch: { [key]: b[key] } },
      () => updateJobBilling(job.id, { ...b, [key]: v })
    )
  }
  return (
    <Card title="Situație de lucrări" subtitle="Click pe sumă ca să o editezi.">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {BILLING_STEPS.map((s, i) => (
          <div key={s.key} className="flex items-start gap-2">
            {i > 0 && (
              <span aria-hidden className="mt-1 hidden text-ink-4 xl:block">
                →
              </span>
            )}
            <div>
              <FieldLabel>{s.label}</FieldLabel>
              <InlineEdit
                type="number"
                value={String(b[s.key])}
                display={
                  <span className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">
                    {lei(b[s.key])}
                  </span>
                }
                onSave={(raw) => saveStep(s.key, raw)}
                inputClassName="w-28 text-stat-sm font-bold tabular-nums"
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line-2 pt-3 text-row text-ink-2">
        <span className="flex items-center gap-2">
          Data facturii:
          <InlineEdit
            type="date"
            value={dataFacturii ?? ''}
            placeholder="nesetată"
            display={
              <span className="font-semibold text-ink-1">
                {dataFacturii ? dataRo(dataFacturii) : <span className="text-ink-3">nesetată</span>}
              </span>
            }
            onSave={(raw) =>
              save(
                { kind: 'billing', id: job.id, patch: { data_facturii: raw || null } },
                { kind: 'billing', id: job.id, patch: { data_facturii: dataFacturii } },
                () => updateJobBilling(job.id, b, raw || null)
              )
            }
            inputClassName="text-row"
          />
        </span>
        {job.kpis.wip > 0 && (
          <span>
            Construit dar neprobat (WIP):{' '}
            <strong className="font-bold tabular-nums text-ink-1">
              {lei(Math.round(job.kpis.wip))}
            </strong>
          </span>
        )}
      </div>
    </Card>
  )
}

/** Costul real al proiectului, dedus din P&L pe cele 6 categorii CVR. */
function CosturiPnl({ p }: { p: ProjectWithKpis }) {
  const c = p.pnlCosts
  if (!c) return null
  const rows: [string, number][] = [
    ['Manoperă (salarii)', c.manopera],
    ['Materiale și consumabile', c.materiale],
    ['Subcontractori', c.subcontractori],
    ['Combustibil și transport', c.combustibil],
    ['Echipamente și utilaje', c.echipamente],
    ['Overheads (cheltuieli generale)', c.overheads],
  ]
  return (
    <Card
      title="Costuri reale · din P&L"
      action={
        <span className="shrink-0 text-row font-bold tabular-nums text-ink-1">{lei(c.total)}</span>
      }
    >
      <div className="divide-y divide-line-1">
        {rows.map(([label, val]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2 text-row">
            <span className="text-ink-2">{label}</span>
            <span className="shrink-0 tabular-nums text-ink-1">{lei(val)}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 border-t border-line-2 pt-3 text-sub text-ink-3">
        Trase automat din plățile din P&amp;L. Manopera și cheltuielile generale se repartizează
        pe proiecte (vezi „Cum se calculează"). Se actualizează pe măsură ce n8n importă facturi.
      </p>
    </Card>
  )
}

/**
 * „Note" — cutia pliată cu informațiile rar folosite: ce se întâmplă la
 * ștergere (doar pentru un proiect), formulele KPI și regulile de cost din P&L.
 * Pliată implicit, ca să nu polueze pagina.
 */
export function Note({ withDeleteInfo }: { withDeleteInfo?: boolean } = {}) {
  const [open, setOpen] = useState(false)
  const rows = [
    ['Progres', 'valoarea taskului × procentul realizat din livrabile, adunat pe tot proiectul'],
    ['Grafic', '(procent planificat azi − procent realizat) × durata jobului, în zile; media pe proiect e ponderată cu valoarea joburilor'],
    ['Cost vs buget', 'bugetul câștigat (buget × procent realizat) minus costurile reale din P&L; plus = sub buget'],
    ['Marjă la zi', '(lucrări executate − costuri reale din P&L) ÷ lucrări executate'],
    ['Încasări', 'încasat ÷ facturat; WIP = lucrări executate care nu au fost încă facturate'],
  ]
  // regulile de repartizare a costurilor din P&L (cerute de Alex, ca să le țină minte).
  // Brief 59: grupa fiecărei categorii NU mai e scrisă aici, ci în P&L (Admin →
  // Categorii, „Grup CVR"); o categorie nouă se grupează o dată, în P&L.
  const costRules: [string, string][] = [
    ['De unde', 'din plățile din P&L (fără cele planificate). Fiecare categorie din P&L are un „Grup CVR" (Admin → Categorii în P&L): materiale, subcontractori, combustibil și transport, echipamente, regie, salarii sau „nu e cost de șantier". O plată împărțită pe mai multe proiecte în P&L ajunge pe fiecare proiect cu partea lui.'],
    ['1. Manoperă (salarii și contribuții)', 'după oameni-zile: orele de pontaj ale proiectului ÷ total ore × totalul salariilor din P&L. Ex: 100 din 1000 oameni-zile pe un proiect = 10% din salarii.'],
    ['2. Materiale și consumabile', 'direct din P&L pe proiect + cota-parte (după valoarea contractului) din materialele pe toată firma („Toate" sau fără proiect).'],
    ['3. Subcontractori', 'direct din P&L pe proiect + cotă din cele pe toată firma.'],
    ['4. Combustibil și transport', 'direct din P&L pe proiect + cotă din cele pe toată firma (reparațiile auto intră aici).'],
    ['5. Echipamente și utilaje', 'categoriile P&L din grupul „echipamente" (ex. scule, unelte, utilaje, închirieri de utilaje); direct pe proiect + cotă din cele pe toată firma.'],
    ['6. Overheads', 'categoriile P&L din grupul „regie" (ex. chirii, utilități, birou, asigurări, servicii, taxe, PPE): cele puse pe proiect rămân pe proiect, cele pe toată firma se repartizează 100% după valoarea contractului (contract mai mare = pondere mai mare).'],
    ['Nu intră', 'categoriile marcate „nu e cost de șantier" în P&L (ex. rate de împrumut, TVA de plată, investiții).'],
  ]
  return (
    <Card className="!p-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-card px-5 py-4 text-left transition-colors duration-[120ms] ease-std hover:bg-paper-1"
      >
        <h3 className="text-card font-semibold text-ink-1">Note</h3>
        <span
          aria-hidden
          className={`text-ink-4 transition-transform duration-[120ms] ease-std ${
            open ? 'rotate-90' : ''
          }`}
        >
          ›
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-5 pb-5">
          {withDeleteInfo && (
            <div>
              <p className="mb-1 text-row font-semibold text-ink-1">Ce se întâmplă la ștergere</p>
              <p className="text-row leading-relaxed text-ink-2">
                CVR, P&amp;L și HR folosesc același proiect. Înainte de ștergere, aplicația verifică
                ce are proiectul: plăți sau încasări în P&amp;L (inclusiv părți din plăți împărțite
                pe proiecte) și zile sau alocări în HR. Dacă are ceva, nu se șterge: îți propune
                „Închide proiectul", iar istoricul rămâne. Un proiect fără nimic se șterge definitiv
                din CVR (joburi, taskuri, raportări, costuri), din HR și din P&amp;L.
              </p>
            </div>
          )}
          <div className={withDeleteInfo ? 'border-t border-line-2 pt-3' : ''}>
            <p className="mb-2 text-row font-semibold text-ink-1">Cum se calculează KPI-urile</p>
            <dl className="space-y-2">
              {rows.map(([term, def]) => (
                <div key={term} className="text-row leading-relaxed">
                  <dt className="inline font-semibold text-ink-1">{term}:</dt>{' '}
                  <dd className="inline text-ink-2">{def}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="border-t border-line-2 pt-3">
            <p className="mb-2 text-row font-semibold text-ink-1">
              Costurile reale — de unde vin și cum se repartizează din P&amp;L
            </p>
            <dl className="space-y-2">
              {costRules.map(([term, def]) => (
                <div key={term} className="text-row leading-relaxed">
                  <dt className="font-semibold text-ink-1">{term}</dt>
                  <dd className="text-ink-2">{def}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </Card>
  )
}

export function ProjectDetail({
  p,
  save,
  onRefetch,
  onSelect,
  oreLucrate,
}: {
  p: ProjectWithKpis
  save: Save
  onRefetch: () => void
  onSelect: (sel: Selection) => void
  /** orele pontate pe proiect, la orice nivel de repartiție */
  oreLucrate: number
}) {
  // toate câmpurile de proiect persistă prin updateProject (care cere patch-ul
  // complet; redenumirea ajunge în P&L prin regula din baza de date), deci
  // construim patch-ul din rândul curent
  function persistProject(over: Partial<{ name: string; client: string; billingMode: 'stadii_fizice' | 'lunara'; startDate: string; endDate: string; isSmall: boolean }>) {
    return updateProject(p.id, {
      name: p.name,
      client: p.client ?? '',
      billingMode: p.billing_mode === 'lunara' ? 'lunara' : 'stadii_fizice',
      startDate: p.start_date ?? '',
      endDate: p.end_date ?? '',
      isSmall: p.is_small,
      ...over,
    })
  }
  const [busy, setBusy] = useState(false)
  // controalele rar folosite (proiect mic / finalizare / ștergere) apar doar
  // când apeși „Editează" — altfel nu le cărăm după noi tot timpul
  const [editing, setEditing] = useState(false)
  // ștergerea (brief 59): întâi întrebăm baza de date ce are proiectul în P&L și
  // în HR; dacă are ceva, fereastra propune „Închide proiectul" în loc de ștergere
  const [checkingDelete, setCheckingDelete] = useState(false)
  const [usage, setUsage] = useState<ProjectUsage | null>(null)

  /** Închide proiectul (același lucru ca „Marchează finalizat"); P&L și HR urmează singure. */
  function closeProject() {
    setUsage(null)
    save(
      { kind: 'project', id: p.id, patch: { active: false } },
      { kind: 'project', id: p.id, patch: { active: p.active } },
      () => setProjectActive(p.id, false)
    )
  }

  /** „Șterge proiectul" confirmat: verifică întâi, șterge doar un proiect fără nimic. */
  async function askDelete() {
    setCheckingDelete(true)
    try {
      const u = await fetchProjectUsage(p.id)
      if (hasUsage(u)) {
        setUsage(u) // deschide fereastra; nimic nu se șterge
        return
      }
      await deleteProject(p.id)
      onSelect({})
      onRefetch()
    } catch (e) {
      toast(`Nu s-a șters: ${(e as Error).message}`)
    } finally {
      setCheckingDelete(false)
    }
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <InlineEdit
            value={p.name}
            display={<span className={entityTitleCls}>{p.name}</span>}
            onSave={(raw) => {
              if (!raw) return
              save(
                { kind: 'project', id: p.id, patch: { name: raw } },
                { kind: 'project', id: p.id, patch: { name: p.name } },
                () => persistProject({ name: raw })
              )
            }}
            inputClassName="w-72 text-stat-sm font-bold"
          />
          <div className="flex items-center gap-2">
            {!p.active && <NeutralPill>Finalizat</NeutralPill>}
            <button
              onClick={() => setEditing((e) => !e)}
              aria-pressed={editing}
              className={`rounded-full border px-3 py-1 text-pill font-semibold transition-colors duration-[120ms] ease-std ${
                editing
                  ? 'border-accent bg-accent-soft text-accent-ink'
                  : 'border-line-3 bg-paper-0 text-ink-2 hover:bg-paper-1'
              }`}
            >
              {editing ? 'Gata' : 'Editează'}
            </button>
            {/* închiderea și ștergerea sunt rare: stau în „…", nu pe card */}
            <MenuActions
              actions={[
                {
                  label: p.active ? 'Marchează finalizat' : 'Reactivează proiectul',
                  disabled: busy,
                  onClick: () => {
                    setBusy(true)
                    save(
                      { kind: 'project', id: p.id, patch: { active: !p.active } },
                      { kind: 'project', id: p.id, patch: { active: p.active } },
                      () => setProjectActive(p.id, !p.active)
                    )
                    setBusy(false)
                  },
                },
                {
                  label: checkingDelete ? 'Verific ce are proiectul…' : 'Șterge proiectul',
                  danger: true,
                  disabled: checkingDelete,
                  onClick: () => void askDelete(),
                },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <div>
            <FieldLabel>Client</FieldLabel>
            <InlineEdit
              value={p.client ?? ''}
              placeholder="fără client"
              onSave={(raw) =>
                save(
                  { kind: 'project', id: p.id, patch: { client: raw || null } },
                  { kind: 'project', id: p.id, patch: { client: p.client } },
                  () => persistProject({ client: raw })
                )
              }
              className="text-row text-ink-1"
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Facturare</FieldLabel>
            <select
              value={p.billing_mode === 'lunara' ? 'lunara' : 'stadii_fizice'}
              onChange={(e) => {
                const v = e.target.value as 'stadii_fizice' | 'lunara'
                save(
                  { kind: 'project', id: p.id, patch: { billing_mode: v } },
                  { kind: 'project', id: p.id, patch: { billing_mode: p.billing_mode } },
                  () => persistProject({ billingMode: v })
                )
              }}
              className="mt-0.5 w-full cursor-pointer rounded-chip bg-transparent text-row text-ink-1 transition-colors duration-[120ms] ease-std hover:bg-paper-1"
            >
              <option value="stadii_fizice">Pe stadii fizice</option>
              <option value="lunara">Lunară</option>
            </select>
          </div>
          <div>
            <FieldLabel>Început</FieldLabel>
            <InlineEdit
              type="date"
              value={p.start_date ?? ''}
              display={<FieldValue>{p.start_date ? dataRo(p.start_date) : DASH}</FieldValue>}
              onSave={(raw) =>
                save(
                  { kind: 'project', id: p.id, patch: { start_date: raw || null } },
                  { kind: 'project', id: p.id, patch: { start_date: p.start_date } },
                  () => persistProject({ startDate: raw })
                )
              }
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Sfârșit</FieldLabel>
            <InlineEdit
              type="date"
              value={p.end_date ?? ''}
              display={<FieldValue>{p.end_date ? dataRo(p.end_date) : DASH}</FieldValue>}
              onSave={(raw) =>
                save(
                  { kind: 'project', id: p.id, patch: { end_date: raw || null } },
                  { kind: 'project', id: p.id, patch: { end_date: p.end_date } },
                  () => persistProject({ endDate: raw })
                )
              }
              inputClassName="text-row"
            />
          </div>
        </div>

        <p className="text-row text-ink-3">
          Contract{' '}
          <span className="font-semibold tabular-nums text-ink-1">
            {lei(Number(p.contract_value))}
          </span>{' '}
          · valoarea = suma taskurilor
        </p>

        <OreLine spent={oreLucrate} plan={planOfProject(p)} />

        {/* controalele rare — apar doar în modul „Editează" */}
        {editing && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line-2 pt-3">
            <label className="flex items-center gap-2 text-row text-ink-2">
              <span className="text-ink-3">Garanție reținută</span>
              <InlineEdit
                type="number"
                value={String(p.retentie_pct ?? 0)}
                display={
                  <span className="font-semibold tabular-nums text-ink-1">
                    {num(Number(p.retentie_pct ?? 0))}%
                  </span>
                }
                onSave={(raw) => {
                  const v = toNum(raw)
                  save(
                    { kind: 'project', id: p.id, patch: { retentie_pct: v } },
                    { kind: 'project', id: p.id, patch: { retentie_pct: p.retentie_pct } },
                    () => updateProjectRetention(p.id, v)
                  )
                }}
                inputClassName="w-14 text-right text-row"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-row text-ink-2">
              <input
                type="checkbox"
                checked={p.is_small}
                onChange={(e) => {
                  const v = e.target.checked
                  save(
                    { kind: 'project', id: p.id, patch: { is_small: v } },
                    { kind: 'project', id: p.id, patch: { is_small: p.is_small } },
                    () => persistProject({ isSmall: v })
                  )
                }}
                className="h-4 w-4 accent-accent"
              />
              Proiect mic
            </label>
          </div>
        )}
      </Card>

      {usage && (
        <Modal title="Proiectul nu se poate șterge" onClose={() => setUsage(null)}>
          <div className="space-y-3 text-row text-ink-2">
            <p>
              <span className="font-semibold text-ink-1">{p.name}</span> are deja date în
              celelalte aplicații. Ștergerea l-ar scoate și din P&amp;L și din HR, deci nu se face.
            </p>
            {usageLines(usage).map((g) => (
              <div key={g.where}>
                <p className="font-semibold text-ink-1">{g.where === 'HR' ? 'În HR (pontaj)' : 'În P&L'}</p>
                <ul className="ml-5 list-disc">
                  {g.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
            <p>
              {p.active
                ? 'Închide proiectul în loc să-l ștergi: dispare din listele de lucru (CVR, P&L, HR), iar istoricul rămâne.'
                : 'Proiectul e deja închis: dispare din listele de lucru, iar istoricul rămâne. Nu e nevoie de nimic altceva.'}
            </p>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <GhostButton onClick={() => setUsage(null)}>Renunță</GhostButton>
            {p.active && <PrimaryButton onClick={closeProject}>Închide proiectul</PrimaryButton>}
          </div>
        </Modal>
      )}

      <FluxFacturareProiect p={p} />
      <CosturiPnl p={p} />
      {/* „Note": ce se întâmplă la ștergere + formulele + regulile de cost */}
      <Note withDeleteInfo />
    </div>
  )
}

// ── Detaliu · JOB ────────────────────────────────────────────────────────

export function BugetVsCostInline({ job, save }: { job: JobWithKpis; save: Save }) {
  function saveBudget(cat: CostCategory, raw: string) {
    const v = toNum(raw)
    const nextRows = COST_CATEGORIES.map((c) => ({
      category: c,
      amount: c === cat ? v : job.budgetByCategory[c],
    }))
    const prevRows = COST_CATEGORIES.map((c) => ({ category: c, amount: job.budgetByCategory[c] }))
    save(
      { kind: 'job', id: job.id, patch: { cvr_job_budgets: nextRows } },
      { kind: 'job', id: job.id, patch: { cvr_job_budgets: prevRows } },
      () => updateJobBudget(job.id, cat, v)
    )
  }
  const overTotal = job.kpis.actualCost > job.kpis.budgetTotal
  return (
    <Card title="Buget vs cost real" subtitle="Bugetul se editează cu click pe valoare.">
      <div className="divide-y divide-line-1">
        {COST_CATEGORIES.map((cat) => {
          const budget = job.budgetByCategory[cat]
          const cost = job.costByCategory[cat]
          const over = cost > budget
          return (
            <div key={cat} className="flex items-center justify-between gap-4 py-2 text-row">
              <span className="text-ink-2">{COST_CATEGORY_LABELS[cat]}</span>
              <span
                className={`shrink-0 tabular-nums ${over ? 'font-bold text-neg' : 'text-ink-1'}`}
              >
                {lei(cost)} <span className="font-normal text-ink-4">/</span>{' '}
                <InlineEdit
                  type="number"
                  value={String(budget)}
                  display={<span className="text-ink-2">{lei(budget)}</span>}
                  onSave={(raw) => saveBudget(cat, raw)}
                  inputClassName="w-24 text-right text-row"
                />
              </span>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-between gap-4 border-t border-line-2 pt-3 text-row">
        <span className="font-semibold text-ink-1">Total</span>
        <span className={`shrink-0 font-bold tabular-nums ${overTotal ? 'text-neg' : 'text-ink-1'}`}>
          {lei(job.kpis.actualCost)} <span className="font-normal text-ink-4">/</span>{' '}
          <span className="font-normal text-ink-2">{lei(job.kpis.budgetTotal)}</span>
        </span>
      </div>
    </Card>
  )
}

export function CosturiJob({ job, save }: { job: JobWithKpis; save: Save }) {
  const [category, setCategory] = useState<CostCategory>('manopera')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = toNum(amount)
    if (!value || value <= 0) {
      toast('Introdu o sumă mai mare ca 0.')
      return
    }
    setBusy(true)
    try {
      // patch optimist cu rândul întors de DB: nu re-citim tot arborele (care
      // include tot istoricul de costuri și ar încetini pe măsură ce crește)
      const row = await addCostEntry(job.id, { category, amount: value, description, entryDate })
      save(
        { kind: 'job', id: job.id, patch: { cvr_cost_entries: [...job.cvr_cost_entries, row] } },
        { kind: 'job', id: job.id, patch: { cvr_cost_entries: job.cvr_cost_entries } },
        async () => {}
      )
      setAmount('')
      setDescription('')
    } catch (err) {
      toast(`Costul nu s-a salvat: ${(err as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  function removeCost(id: string) {
    const prev = job.cvr_cost_entries
    save(
      { kind: 'job', id: job.id, patch: { cvr_cost_entries: prev.filter((c) => c.id !== id) } },
      { kind: 'job', id: job.id, patch: { cvr_cost_entries: prev } },
      () => deleteCostEntry(id)
    )
  }

  return (
    <Card title="Costuri înregistrate">
      {job.cvr_cost_entries.length === 0 ? (
        <p className="text-row text-ink-3">Niciun cost înregistrat încă.</p>
      ) : (
        <div className="divide-y divide-line-1">
          {[...job.cvr_cost_entries]
            .sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1))
            .map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-2 text-row">
                <span className="w-24 shrink-0 text-ink-3">{dataRo(c.entry_date)}</span>
                <span className="w-28 shrink-0 text-ink-2">
                  {COST_CATEGORY_LABELS[c.category]}
                </span>
                <span className="flex-1 truncate text-ink-3">{c.description}</span>
                <span className="shrink-0 font-semibold tabular-nums text-ink-1">
                  {lei(Number(c.amount))}
                </span>
                <DangerButton label="✕" armedLabel="Sigur?" onConfirmed={() => removeCost(c.id)} />
              </div>
            ))}
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-3 border-t border-line-2 pt-4">
        <h4 className="text-row font-semibold text-ink-1">Adaugă cost</h4>
        <div className="grid grid-cols-2 gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CostCategory)}
            className={addInputCls}
            aria-label="Categorie"
          >
            {COST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {COST_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Suma (lei)"
            inputMode="decimal"
            className={addInputCls}
            aria-label="Suma în lei"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descriere"
            className={addInputCls}
            aria-label="Descriere"
          />
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className={addInputCls}
            aria-label="Data"
          />
        </div>
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? 'Se salvează…' : 'Salvează costul'}
        </PrimaryButton>
      </form>
    </Card>
  )
}

export function JobDetail({
  p,
  job,
  save,
  onRefetch,
  onSelect,
  oreLucrate,
}: {
  p: ProjectWithKpis
  job: JobWithKpis
  save: Save
  onRefetch: () => void
  onSelect: (sel: Selection) => void
  /** orele pontate pe job (ale lui + ale taskurilor lui) */
  oreLucrate: number
}) {
  const [duplicating, setDuplicating] = useState(false)
  // updateJob persistă nume+date împreună (mutația existentă); bugetele au mutația lor
  function persistJob(over: Partial<{ name: string; startDate: string; endDate: string }>) {
    return updateJob(
      job.id,
      { name: job.name, startDate: job.start_date, endDate: job.end_date, ...over },
      job.budgetByCategory
    )
  }
  const k = job.kpis
  // graficul e verdictul acestui card: doar „în urmă" primește culoare
  const schedTone = toneOf(scheduleColor(k.behindDays))
  const targetInvoice = jobTargetInvoiceDate(job)
  // manopera jobului: bugetul pe categoria „manopera" (orele au planul lor, 0023)
  const bugetManopera = job.budgetByCategory.manopera ?? 0

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <InlineEdit
            value={job.name}
            display={<span className={entityTitleCls}>{job.name}</span>}
            onSave={(raw) => {
              if (!raw) return
              save(
                { kind: 'job', id: job.id, patch: { name: raw } },
                { kind: 'job', id: job.id, patch: { name: job.name } },
                () => persistJob({ name: raw })
              )
            }}
            inputClassName="w-72 text-stat-sm font-bold"
          />
          <div className="flex items-center gap-2">
            <span className="text-row font-bold tabular-nums text-ink-1">{lei(k.value)}</span>
            {/* duplicarea și ștergerea sunt rare: stau în „…", nu pe card */}
            <MenuActions
              actions={[
                {
                  label: duplicating ? 'Se duplică…' : 'Duplică jobul',
                  disabled: duplicating,
                  onClick: () => {
                    setDuplicating(true)
                    duplicateJob(
                      p.id,
                      {
                        name: job.name,
                        start_date: job.start_date,
                        end_date: job.end_date,
                        tasks: job.tasks,
                        budgets: job.budgetByCategory,
                      },
                      p.jobs.length + 1
                    )
                      .then(() => onRefetch())
                      .catch((e: Error) => toast(`Nu s-a duplicat: ${e.message}`))
                      .finally(() => setDuplicating(false))
                  },
                },
                {
                  label: 'Șterge jobul',
                  danger: true,
                  onClick: () => {
                    deleteJob(job.id)
                      .then(() => {
                        onSelect({ projectId: p.id })
                        onRefetch()
                      })
                      .catch((e: Error) => toast(`Nu s-a șters: ${e.message}`))
                  },
                },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
          <div>
            <FieldLabel>Început</FieldLabel>
            <InlineEdit
              type="date"
              value={job.start_date}
              display={<FieldValue>{dataRo(job.start_date)}</FieldValue>}
              onSave={(raw) => {
                if (!raw) return
                save(
                  { kind: 'job', id: job.id, patch: { start_date: raw } },
                  { kind: 'job', id: job.id, patch: { start_date: job.start_date } },
                  () => persistJob({ startDate: raw })
                )
              }}
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Sfârșit</FieldLabel>
            <InlineEdit
              type="date"
              value={job.end_date}
              display={<FieldValue>{dataRo(job.end_date)}</FieldValue>}
              onSave={(raw) => {
                if (!raw) return
                save(
                  { kind: 'job', id: job.id, patch: { end_date: raw } },
                  { kind: 'job', id: job.id, patch: { end_date: job.end_date } },
                  () => persistJob({ endDate: raw })
                )
              }}
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Grafic</FieldLabel>
            <FieldValue
              className={schedTone === 'pos' ? '' : `font-semibold ${toneText(schedTone)}`}
            >
              {scheduleText(k.behindDays)}
            </FieldValue>
          </div>
          {/* La nivel de job se vede DOAR manopera: ore și valoare. Materialele,
              utilajele, transportul, indirectele și profitul stau la proiect. */}
          <div>
            <FieldLabel>Manoperă</FieldLabel>
            <FieldValue className="tabular-nums">{lei(bugetManopera)}</FieldValue>
          </div>
          <div>
            <FieldLabel>Ore planificate</FieldLabel>
            <FieldValue className="tabular-nums">{num(planOfJob(job))}</FieldValue>
          </div>
          {/* ținta de facturare a jobului (0020): taskurile fără dată proprie o moștenesc */}
          <div>
            <FieldLabel>Facturare țintă</FieldLabel>
            <InlineEdit
              type="date"
              value={targetInvoice ?? ''}
              placeholder="neplanificată"
              display={
                <FieldValue>
                  {targetInvoice ? (
                    dataRo(targetInvoice)
                  ) : (
                    <span className="text-ink-3">neplanificată</span>
                  )}
                </FieldValue>
              }
              onSave={(raw) =>
                save(
                  { kind: 'billing', id: job.id, patch: { target_invoice_date: raw || null } },
                  { kind: 'billing', id: job.id, patch: { target_invoice_date: targetInvoice } },
                  () => updateJobTargetInvoiceDate(job.id, raw || null)
                )
              }
              inputClassName="text-row"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <ProgressBar donePct={k.donePct} planPct={k.planPct} className="flex-1" />
          <span className="shrink-0 text-row font-bold tabular-nums text-ink-1">
            {pct(k.donePct)}
          </span>
        </div>

        <OreLine spent={oreLucrate} plan={planOfJob(job)} />

        {/* alunecarea față de planul INIȚIAL — se vede doar când există */}
        {k.baselineSlipDays !== null && Math.abs(k.baselineSlipDays) >= 1 && (
          <p className="text-sub text-ink-3">
            Față de planul inițial ({dataRo(job.baseline_end_date!)}):{' '}
            <strong className={k.baselineSlipDays > 0 ? 'text-neg' : 'text-pos'}>
              {k.baselineSlipDays > 0 ? '+' : '−'}
              {zile(Math.abs(k.baselineSlipDays))}
            </strong>
          </p>
        )}

      </Card>

      <SituatieJob job={job} save={save} />
    </div>
  )
}

// ── Detaliu · TASK ───────────────────────────────────────────────────────

// Lățimile coloanelor tabelului de livrabile, într-un singur loc, ca antetul și
// rândurile să nu se desincronizeze niciodată.
const D_UM = 'w-[52px] shrink-0'
const D_QTY = 'w-[140px] shrink-0'
const D_PROGRESS = 'w-[116px] shrink-0'
const D_DEL = 'w-[40px] shrink-0'

export function TaskDetail({
  p,
  job,
  task,
  save,
  onRefetch,
  onSelect,
  oreLucrate,
}: {
  p: ProjectWithKpis
  job: JobWithKpis
  task: TaskRow
  save: Save
  onRefetch: () => void
  onSelect: (sel: Selection) => void
  /** orele pontate direct pe task */
  oreLucrate: number
}) {
  const manDays = useTaskManDays(useMemo(() => [task.id], [task.id]))
  // ținta jobului: taskul o moștenește dacă n-are una proprie (0020)
  const jobTarget = jobTargetInvoiceDate(job)
  const consumedMd = manDays[task.id] ?? 0
  const [adding, setAdding] = useState(false)
  const [newRow, setNewRow] = useState({ name: '', um: 'buc', total: '', weight: '', manDays: '' })

  const pctDone = taskPct(
    task.deliverables.map((d) => ({
      qtyTotal: Number(d.qty_total),
      qtyDone: Number(d.qty_done),
      weight: Number(d.weight),
    }))
  )
  const weightSum = task.deliverables.reduce((s, d) => s + Number(d.weight), 0)

  // Ținta de efort: planul e suma oamenilor-zile pe livrabile (fallback: task)
  const deliverablesMd = task.deliverables.reduce(
    (s, d) => s + (d.planned_man_days == null ? 0 : Number(d.planned_man_days)),
    0
  )
  const plannedMd =
    deliverablesMd > 0
      ? deliverablesMd
      : task.planned_man_days == null
        ? null
        : Number(task.planned_man_days)
  // efortul în oameni-zile: câștigat (plan × progres fizic) vs consumat
  const effort = plannedMd && plannedMd > 0 ? effortKpis(plannedMd, consumedMd, pctDone) : null
  // la nivel de task se arată DOAR manopera: orele planificate și valoarea lor
  const orePlanTask = manDaysToHours(plannedMd)
  const manoperaLei = Math.round(orePlanTask * TARIF_ORA)
  const targetLine = effort === null ? null : Math.min(effort.consumedPct, 1)

  function persistTask(over: Partial<{ name: string; value: number }>) {
    return updateTask(task.id, { name: task.name, value: Number(task.value), ...over })
  }

  /** Salvează o celulă a unui livrabil (patch complet construit din rândul curent). */
  function saveDeliv(
    d: TaskRow['deliverables'][number],
    field: 'name' | 'um' | 'qty_done' | 'qty_total' | 'weight' | 'planned_man_days',
    raw: string
  ) {
    const parsed =
      field === 'name' || field === 'um'
        ? raw
        : field === 'planned_man_days'
          ? raw.trim() === ''
            ? null
            : toNum(raw)
          : toNum(raw)
    save(
      { kind: 'deliverable', id: d.id, patch: { [field]: parsed } },
      { kind: 'deliverable', id: d.id, patch: { [field]: d[field] } },
      () =>
        updateDeliverable(d.id, {
          name: field === 'name' ? (parsed as string) : d.name,
          um: field === 'um' ? (parsed as string) : d.um,
          qtyTotal: field === 'qty_total' ? (parsed as number) : Number(d.qty_total),
          qtyDone: field === 'qty_done' ? (parsed as number) : Number(d.qty_done),
          weight: field === 'weight' ? (parsed as number) : Number(d.weight),
          plannedManDays:
            field === 'planned_man_days'
              ? (parsed as number | null)
              : d.planned_man_days == null
                ? null
                : Number(d.planned_man_days),
        })
    )
  }

  function removeDeliv(id: string) {
    const prev = task.deliverables
    save(
      { kind: 'task', id: task.id, patch: { deliverables: prev.filter((d) => d.id !== id) } },
      { kind: 'task', id: task.id, patch: { deliverables: prev } },
      () => deleteDeliverable(id)
    )
  }

  async function saveNewDeliv() {
    if (!newRow.name.trim() || toNum(newRow.total) <= 0) {
      toast('Completează numele și cantitatea totală.')
      return
    }
    try {
      await addDeliverable(
        task.id,
        {
          name: newRow.name.trim(),
          um: newRow.um.trim() || 'buc',
          qtyTotal: toNum(newRow.total),
          qtyDone: 0,
          weight: toNum(newRow.weight),
          plannedManDays: newRow.manDays.trim() === '' ? null : toNum(newRow.manDays),
        },
        task.deliverables.length + 1
      )
      setAdding(false)
      setNewRow({ name: '', um: 'buc', total: '', weight: '', manDays: '' })
      onRefetch()
    } catch (e) {
      toast(`Livrabilul nu s-a creat: ${(e as Error).message}`)
    }
  }

  function setStatus(status: 'in_lucru' | 'finalizat') {
    save(
      { kind: 'task', id: task.id, patch: { status } },
      { kind: 'task', id: task.id, patch: { status: task.status } },
      () => setTaskStatus(task.id, status)
    )
  }

  const index = job.tasks.findIndex((t) => t.id === task.id)

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-row tabular-nums text-ink-3">
              {String(index + 1).padStart(2, '0')} ·
            </span>
            <InlineEdit
              value={task.name}
              display={<span className={entityTitleCls}>{task.name}</span>}
              onSave={(raw) => {
                if (!raw) return
                save(
                  { kind: 'task', id: task.id, patch: { name: raw } },
                  { kind: 'task', id: task.id, patch: { name: task.name } },
                  () => persistTask({ name: raw })
                )
              }}
              inputClassName="w-72 text-stat-sm font-bold"
            />
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={task.status} />
            <span className="text-row font-bold tabular-nums text-ink-1">{lei(manoperaLei)}</span>
          </div>
        </div>

        {/* Datele de plan ale taskului (bara lui din Gantt) + ținta de facturare */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <FieldLabel>Început plan</FieldLabel>
            <InlineEdit
              type="date"
              value={task.start_date ?? ''}
              display={
                <FieldValue>{task.start_date ? dataRo(task.start_date) : 'ca jobul'}</FieldValue>
              }
              onSave={(raw) =>
                save(
                  { kind: 'task', id: task.id, patch: { start_date: raw || null } },
                  { kind: 'task', id: task.id, patch: { start_date: task.start_date } },
                  () => updateTaskDates(task.id, raw || null, task.end_date)
                )
              }
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Sfârșit plan</FieldLabel>
            <InlineEdit
              type="date"
              value={task.end_date ?? ''}
              display={<FieldValue>{task.end_date ? dataRo(task.end_date) : 'ca jobul'}</FieldValue>}
              onSave={(raw) =>
                save(
                  { kind: 'task', id: task.id, patch: { end_date: raw || null } },
                  { kind: 'task', id: task.id, patch: { end_date: task.end_date } },
                  () => updateTaskDates(task.id, task.start_date, raw || null)
                )
              }
              inputClassName="text-row"
            />
          </div>
          <div>
            <FieldLabel>Facturare țintă</FieldLabel>
            <InlineEdit
              type="date"
              value={task.target_invoice_date ?? ''}
              placeholder="neplanificat"
              display={
                <FieldValue>
                  {task.target_invoice_date ? (
                    dataRo(task.target_invoice_date)
                  ) : jobTarget ? (
                    // fără dată proprie, taskul merge cu jobul — o spunem, nu o ascundem
                    <span className="text-ink-3">
                      {dataRo(jobTarget)} <span className="text-sub">· de la job</span>
                    </span>
                  ) : (
                    <span className="text-ink-3">neplanificat</span>
                  )}
                </FieldValue>
              }
              onSave={(raw) =>
                save(
                  { kind: 'task', id: task.id, patch: { target_invoice_date: raw || null } },
                  {
                    kind: 'task',
                    id: task.id,
                    patch: { target_invoice_date: task.target_invoice_date },
                  },
                  () => updateTaskInvoiceDate(task.id, raw || null)
                )
              }
              inputClassName="text-row"
            />
          </div>
          <div>
            {/* banul, nu doar procentul — moneda în care gândește restul aplicației */}
            <FieldLabel>Manoperă</FieldLabel>
            <FieldValue className="font-bold tabular-nums">{lei(manoperaLei)}</FieldValue>
          </div>
          <div>
            <FieldLabel>Ore planificate</FieldLabel>
            <FieldValue className="tabular-nums">{num(orePlanTask)}</FieldValue>
          </div>
        </div>

        <OreLine spent={oreLucrate} plan={orePlanTask} />

        <div className="flex flex-wrap items-center gap-2 border-t border-line-2 pt-3">
          {task.status === 'neinceput' && (
            <PrimaryButton onClick={() => setStatus('in_lucru')}>Pornește taskul</PrimaryButton>
          )}
          {task.status === 'in_lucru' && (
            <button
              onClick={() => setStatus('finalizat')}
              className="rounded-btn bg-accent-soft px-[15px] py-[9px] text-row font-semibold text-accent-ink transition-colors duration-[120ms] ease-std hover:bg-pos-bg"
            >
              Marchează finalizat
            </button>
          )}
          {task.status === 'finalizat' && (
            <GhostButton onClick={() => setStatus('in_lucru')}>Redeschide taskul</GhostButton>
          )}
          <div className="ml-auto">
            {/* duplicarea și ștergerea sunt rare: stau în „…", nu pe card */}
            <MenuActions
              actions={[
                {
                  label: 'Duplică taskul',
                  onClick: () => {
                    duplicateTask(job.id, task, job.tasks.length + 1)
                      .then(() => onRefetch())
                      .catch((e: Error) => toast(`Nu s-a duplicat: ${e.message}`))
                  },
                },
                {
                  label: 'Șterge taskul',
                  danger: true,
                  onClick: () => {
                    deleteTask(task.id)
                      .then(() => {
                        onSelect({ projectId: p.id, jobId: job.id })
                        onRefetch()
                      })
                      .catch((e: Error) => toast(`Nu s-a șters: ${e.message}`))
                  },
                },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Livrabilele — tabelul principal al ecranului, toate celulele editabile cu click */}
      <Card
        className="overflow-hidden"
        title="Livrabile"
        subtitle="Orice celulă se editează cu click."
        action={
          <GhostButton className="shrink-0" onClick={() => setAdding((a) => !a)}>
            + Livrabil
          </GhostButton>
        }
      >
        

        <div className="-mx-5 overflow-x-auto">
          <div className="min-w-[620px]">
            <TableHead>
              <span className="min-w-0 flex-1">Livrabil</span>
              <span className={D_UM}>UM</span>
              <span className={`${D_QTY} text-right`}>Realizat / total</span>
              <span className={D_PROGRESS}>Progres</span>
              <span className={D_DEL} aria-hidden />
            </TableHead>

            {task.deliverables.length === 0 ? (
              <EmptyState title="Taskul nu are livrabile">
                Adaugă primul livrabil ca să poți raporta cantități de pe șantier.
              </EmptyState>
            ) : (
              task.deliverables.map((d) => {
                const dp = deliverablePct(Number(d.qty_done), Number(d.qty_total))
                return (
                  <TableRow key={d.id}>
                    <div className="min-w-0 flex-1">
                      <InlineEdit
                        value={d.name}
                        className="block truncate font-semibold text-ink-1"
                        onSave={(raw) => {
                          if (raw) saveDeliv(d, 'name', raw)
                        }}
                        inputClassName="w-full text-row"
                      />
                    </div>
                    <div className={D_UM}>
                      <InlineEdit
                        value={d.um}
                        className="text-ink-2"
                        onSave={(raw) => {
                          if (raw) saveDeliv(d, 'um', raw)
                        }}
                        inputClassName="w-10 text-row"
                      />
                    </div>
                    <div
                      className={`${D_QTY} flex items-center justify-end gap-1 whitespace-nowrap tabular-nums`}
                    >
                      <InlineEdit
                        type="number"
                        value={String(d.qty_done)}
                        display={
                          <span className="font-bold text-ink-1">{num(Number(d.qty_done))}</span>
                        }
                        onSave={(raw) => saveDeliv(d, 'qty_done', raw)}
                        inputClassName="w-16 text-right text-row"
                      />
                      <span className="text-ink-4">/</span>
                      <InlineEdit
                        type="number"
                        value={String(d.qty_total)}
                        display={<span className="text-ink-2">{num(Number(d.qty_total))}</span>}
                        onSave={(raw) => saveDeliv(d, 'qty_total', raw)}
                        inputClassName="w-16 text-right text-row"
                      />
                    </div>
                    <div className={`${D_PROGRESS} flex items-center gap-2`}>
                      <ProgressBar
                        donePct={dp}
                        planPct={targetLine ?? undefined}
                        className="min-w-0 flex-1"
                      />
                      <span className="w-10 shrink-0 text-right tabular-nums text-ink-2">
                        {pct(dp)}
                      </span>
                    </div>
                    <div className={`${D_DEL} flex justify-end`}>
                      <DangerButton label="✕" armedLabel="!" onConfirmed={() => removeDeliv(d.id)} />
                    </div>
                  </TableRow>
                )
              })
            )}
          </div>
        </div>

        {adding && (
          <div className="mt-3 grid grid-cols-[minmax(100px,1fr)_56px_80px_60px_60px_auto] items-center gap-2 rounded-chip bg-paper-1 p-2">
            <input
              autoFocus
              className={addInputCls}
              placeholder="Numele livrabilului"
              value={newRow.name}
              onChange={(e) => setNewRow((r) => ({ ...r, name: e.target.value }))}
              onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
            />
            <input
              className={addInputCls}
              placeholder="UM"
              value={newRow.um}
              onChange={(e) => setNewRow((r) => ({ ...r, um: e.target.value }))}
            />
            <input
              className={addInputCls}
              placeholder="Total"
              inputMode="decimal"
              value={newRow.total}
              onChange={(e) => setNewRow((r) => ({ ...r, total: e.target.value }))}
            />
            <input
              className={addInputCls}
              placeholder={`${Math.max(0, 100 - Math.round(weightSum))}%`}
              inputMode="decimal"
              value={newRow.weight}
              onChange={(e) => setNewRow((r) => ({ ...r, weight: e.target.value }))}
              onFocus={() => {
                if (newRow.weight === '')
                  setNewRow((r) => ({ ...r, weight: String(Math.max(0, 100 - Math.round(weightSum))) }))
              }}
            />
            <input
              className={addInputCls}
              placeholder="O-Z"
              inputMode="decimal"
              value={newRow.manDays}
              onChange={(e) => setNewRow((r) => ({ ...r, manDays: e.target.value }))}
            />
            <div className="flex gap-1.5">
              <PrimaryButton onClick={() => void saveNewDeliv()}>Adaugă</PrimaryButton>
              <GhostButton title="Renunță" onClick={() => setAdding(false)}>
                ✕
              </GhostButton>
            </div>
          </div>
        )}

        <p className="mt-3 text-row text-ink-3">
          <strong className="font-bold tabular-nums text-ink-1">{pct(pctDone)}</strong> din valoarea
          taskului realizată
        </p>
      </Card>

      {/* Efortul, în ORE — două bare separate, verdictul tot în ore:
          „munca făcută a câștigat X ore din plan, ai consumat Y" (nu procente amestecate) */}
      {effort !== null && (
        <Card
          className="space-y-3"
          title="Efort (ore)"
          action={
            <span
              className={`shrink-0 text-row font-bold tabular-nums ${
                effort.variance < 0 ? 'text-neg' : 'text-pos'
              }`}
            >
              {effort.variance >= 0
                ? `economie ${num(manDaysToHours(Math.abs(effort.variance)))} ore`
                : `depășire ${num(manDaysToHours(Math.abs(effort.variance)))} ore`}
            </span>
          }
        >
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sub text-ink-3">
              <span>Progres fizic</span>
              <span className="tabular-nums">
                {pct(pctDone)} · {num(manDaysToHours(effort.earned))} din{' '}
                {num(manDaysToHours(effort.planned))} ore câștigate
              </span>
            </div>
            <ProgressBar donePct={pctDone} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sub text-ink-3">
              <span>Ore consumate din plan</span>
              <span className="tabular-nums">
                {pct(effort.consumedPct)} · {num(manDaysToHours(effort.consumed))} din{' '}
                {num(manDaysToHours(effort.planned))} ore
              </span>
            </div>
            <ProgressBar
              donePct={Math.min(effort.consumedPct, 1)}
              tone={effort.variance < 0 ? 'neg' : 'neutral'}
            />
          </div>

          <p className="text-sub leading-relaxed text-ink-3">
            {effort.variance >= 0
              ? 'Munca făcută a „câștigat" mai multe ore decât ai consumat — echipa produce în ritmul planificat sau mai bine.'
              : 'Ai consumat mai multe ore decât a „câștigat" munca făcută — la ritmul ăsta, taskul depășește planul de manoperă.'}
          </p>
        </Card>
      )}
    </div>
  )
}

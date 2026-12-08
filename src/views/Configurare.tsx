// Wizard-ul „Configurare proiect" în 4 pași:
//  1. Informații proiect  2. Joburi + buget pe 5 categorii
//  3. Taskuri             4. Livrabile (UM / cantitate / pondere)
// Cu bară laterală de sumar („Valoare totală contract") și verificarea live
// „Ponderile dintr-un task trebuie să însumeze 100%".
import { useMemo, useRef, useState } from 'react'
import { COST_CATEGORIES, COST_CATEGORY_LABELS, type CostCategory } from '../data/projects'
import { createProject, type NewProject } from '../data/mutations'
// toNum e parserul UNIC de numere românești (înlocuiește vechiul toNumber local,
// care citea „2.500" ca 2,5 — bug de introducere de date în wizard)
import { lei, toNum as toNumber } from '../lib/format'
import {
  BackLink,
  Card,
  ErrorStrip,
  GhostButton,
  PrimaryButton,
} from '../components/ui'
import { PageHeader } from '../components/Shell'

// ── Starea wizard-ului (totul client-side până la Salvează) ──────────────
interface WJob {
  key: number
  name: string
  startDate: string
  endDate: string
  /** valoarea contractată a jobului, lei (0039 — jobul e frunza) */
  value: string
  budgets: Record<CostCategory, string>
}

const EMPTY_BUDGETS: Record<CostCategory, string> = {
  manopera: '',
  utilaje: '',
  materiale: '',
  subcontractori: '',
  transport: '',
  organizare: '',
}

const STEPS = ['Informații proiect', 'Joburi și bugete']

// Câmpurile: contur line-2 în repaus, line-3 la hover, accent la focus.
// Fără `outline-none` — inelul global de :focus-visible rămâne vizibil.
const inputCls =
  'w-full rounded-btn border border-line-2 bg-paper-0 px-3 py-2 text-row text-ink-1 transition-colors duration-[120ms] ease-std placeholder:text-ink-4 hover:border-line-3 focus:border-accent'
const labelCls = 'mb-1 block text-sub font-medium text-ink-3'
// Ștergerea stă discretă în repaus; roșul apare doar la hover (un buton roșu
// neapăsat e alarmă falsă).
const removeBtnCls =
  'rounded-btn px-2 py-1 text-row font-semibold text-ink-3 transition-colors duration-[120ms] ease-std hover:bg-neg-bg hover:text-neg-pill'

export function ConfigurareView({
  onDone,
  onCancel,
}: {
  onDone: () => void
  onCancel: () => void
}) {
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // pasul 1
  const [name, setName] = useState('')
  const [client, setClient] = useState('')
  const [billingMode, setBillingMode] = useState<'stadii_fizice' | 'lunara'>('stadii_fizice')
  const [isSmall, setIsSmall] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // pașii 2–4
  const [jobs, setJobs] = useState<WJob[]>([])
  const keyRef = useRef(1)

  function newKey(): number {
    return keyRef.current++
  }

  // ── Sumar: valoarea totală a contractului = suma valorilor joburilor ──
  const totalValue = useMemo(() => jobs.reduce((s, j) => s + toNumber(j.value), 0), [jobs])

  // Obligatorii sunt DOAR numele proiectului și clientul. Joburile sunt
  // opționale: se pot adăuga și mai târziu, din pagina proiectului. La crearea
  // proiectului de multe ori nu se știu încă toate detaliile.
  const basicsValid = name.trim().length > 0 && client.trim().length > 0

  // Ce s-a ADĂUGAT dar e incomplet, deci nu se poate salva. Un rând gol
  // nu e obligatoriu, dar dacă există trebuie să aibă minimul cerut de baza
  // de date (ex. un job are mereu nume + început + sfârșit).
  const saveIssues = useMemo(() => {
    const issues: string[] = []
    if (!name.trim()) issues.push('Completează numele proiectului.')
    if (!client.trim()) issues.push('Completează clientul / beneficiarul.')
    if (jobs.some((j) => !j.name.trim() || !j.startDate || !j.endDate))
      issues.push('Un job adăugat nu are nume sau date. Completează-l sau elimină-l.')
    if (jobs.some((j) => j.startDate && j.endDate && j.endDate < j.startDate))
      issues.push('Un job se termină înainte să înceapă.')
    return issues
  }, [name, client, jobs])

  const canSave = saveIssues.length === 0

  async function save() {
    setBusy(true)
    setError(null)
    const payload: NewProject = {
      name: name.trim(),
      client: client.trim(),
      billingMode,
      startDate,
      endDate,
      isSmall,
      jobs: jobs.map((j) => ({
        name: j.name.trim(),
        startDate: j.startDate,
        endDate: j.endDate,
        value: toNumber(j.value),
        budgets: Object.fromEntries(
          COST_CATEGORIES.map((c) => [c, toNumber(j.budgets[c])])
        ) as Record<CostCategory, number>,
      })),
    }
    try {
      await createProject(payload)
      onDone()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-8 py-6">
      <PageHeader
        title="Proiect nou"
        back={<BackLink label="Proiecte" onClick={onCancel} />}
      />

      {/* indicator de pași — arată ca un control segmentat: pasul curent pe
          accent, pașii făcuți pe accent-soft, cei rămași pe fundalul segment */}
      <div className="flex flex-wrap gap-0.5 rounded-[11px] bg-segment p-[3px]">
        {STEPS.map((s, i) => (
          <span
            key={s}
            aria-current={i === step ? 'step' : undefined}
            className={`rounded-chip px-3 py-1.5 text-row font-semibold ${
              i === step
                ? 'bg-accent text-paper-0 shadow-seg'
                : i < step
                  ? 'bg-accent-soft text-accent-ink'
                  : 'text-ink-3'
            }`}
          >
            {i + 1}. {s}
          </span>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          {/* ── Pasul 1: Informații proiect ── */}
          {step === 0 && (
            <Card className="space-y-4">
              <p className="text-row text-ink-3">
                Doar numele și clientul sunt obligatorii. Restul se poate completa și mai târziu, din pagina proiectului.
              </p>
              <div>
                <label className={labelCls}>Nume proiect *</label>
                <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Termoficare Sector 4" />
              </div>
              <div>
                <label className={labelCls}>Client / beneficiar *</label>
                <input className={inputCls} value={client} onChange={(e) => setClient(e.target.value)} placeholder="ex. CMTEB" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelCls}>Facturare</label>
                  <select
                    className={inputCls}
                    value={billingMode}
                    onChange={(e) => setBillingMode(e.target.value as 'stadii_fizice' | 'lunara')}
                  >
                    <option value="stadii_fizice">Pe stadii fizice</option>
                    <option value="lunara">Lunară</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Început</label>
                  <input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label className={labelCls}>Sfârșit</label>
                  <input type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-row text-ink-2">
                <input
                  type="checkbox"
                  checked={isSmall}
                  onChange={(e) => setIsSmall(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Proiect mic — stă în secțiunea „Proiecte mici", nu în lista principală
              </label>
            </Card>
          )}

          {/* ── Pasul 2: Joburi + bugete pe 5 categorii ── */}
          {step === 1 && (
            <>
              {jobs.length === 0 && (
                <p className="text-row text-ink-3">
                  Opțional. Poți sări peste acest pas și adăuga joburile mai târziu.
                </p>
              )}
              {jobs.map((j, ji) => (
                <Card key={j.key} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-card font-semibold text-ink-1">Job {ji + 1}</h3>
                    <button
                      className={removeBtnCls}
                      onClick={() => setJobs((old) => old.filter((x) => x.key !== j.key))}
                    >
                      Elimină
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className={labelCls}>Nume job</label>
                      <input
                        className={inputCls}
                        value={j.name}
                        placeholder="ex. PT4"
                        onChange={(e) =>
                          setJobs((old) => old.map((x) => (x.key === j.key ? { ...x, name: e.target.value } : x)))
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Început</label>
                      <input
                        type="date"
                        className={inputCls}
                        value={j.startDate}
                        onChange={(e) =>
                          setJobs((old) => old.map((x) => (x.key === j.key ? { ...x, startDate: e.target.value } : x)))
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Sfârșit</label>
                      <input
                        type="date"
                        className={inputCls}
                        value={j.endDate}
                        onChange={(e) =>
                          setJobs((old) => old.map((x) => (x.key === j.key ? { ...x, endDate: e.target.value } : x)))
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Valoare (lei)</label>
                      <input
                        className={inputCls}
                        inputMode="decimal"
                        value={j.value}
                        placeholder="0"
                        onChange={(e) =>
                          setJobs((old) => old.map((x) => (x.key === j.key ? { ...x, value: e.target.value } : x)))
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <p className={labelCls}>Buget pe categorii (lei)</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {COST_CATEGORIES.map((c) => (
                        <div key={c}>
                          <label className={labelCls}>{COST_CATEGORY_LABELS[c]}</label>
                          <input
                            className={inputCls}
                            inputMode="decimal"
                            value={j.budgets[c]}
                            placeholder="0"
                            onChange={(e) =>
                              setJobs((old) =>
                                old.map((x) =>
                                  x.key === j.key
                                    ? { ...x, budgets: { ...x.budgets, [c]: e.target.value } }
                                    : x
                                )
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              ))}
              <GhostButton
                onClick={() =>
                  setJobs((old) => [
                    ...old,
                    {
                      key: newKey(),
                      name: '',
                      startDate: '',
                      endDate: '',
                      value: '',
                      budgets: { ...EMPTY_BUDGETS },
                    },
                  ])
                }
              >
                + Adaugă job
              </GhostButton>
            </>
          )}

          {error && <ErrorStrip message={`Eroare la salvare: ${error}`} />}

          {/* ce lipsește ca să se poată salva (doar după ce s-a început completarea,
              ca să nu apară roșu pe un formular gol) */}
          {!canSave && (step > 0 || name.trim() || client.trim()) && (
            <p className="text-row font-medium text-neg-pill">{saveIssues[0]}</p>
          )}

          {/* navigare între pași: „Salvează proiectul" e disponibil pe orice pas,
              „Continuă" doar te duce mai departe, fără să ceară restul câmpurilor */}
          <div className="flex items-center justify-between gap-2">
            <GhostButton onClick={() => (step === 0 ? onCancel() : setStep((s) => s - 1))}>
              {step === 0 ? 'Renunță' : '← Înapoi'}
            </GhostButton>
            <div className="flex items-center gap-2">
              {step < 1 && (
                <GhostButton disabled={!basicsValid} onClick={() => setStep((s) => s + 1)}>
                  Continuă →
                </GhostButton>
              )}
              <PrimaryButton disabled={!canSave || busy} onClick={() => void save()}>
                {busy ? 'Se salvează…' : 'Salvează proiectul'}
              </PrimaryButton>
            </div>
          </div>
        </div>

        {/* ── Sumar lateral ── */}
        <div>
          <Card title="Sumar" subtitle="Valoare totală contract" className="sticky top-16">
            <p className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">
              {lei(totalValue)}
            </p>
            <div className="mt-3 space-y-1 border-t border-line-1 pt-3 text-row text-ink-3">
              <p>{jobs.length === 1 ? 'un job' : `${jobs.length} joburi`}</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

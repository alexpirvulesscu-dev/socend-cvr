// Fereastra „Editează" a proiectului (sugestia lui Alex, 18.12): proiectul
// (nume, client, perioadă, proiect mic) și jobul deschis (nume, valoare,
// perioadă, subcontractor). Butonul apare doar pentru contul lui Alex.
import { useState } from 'react'
import type { EntityPatch, JobWithKpis, ProjectWithKpis } from '../../data/projects'
import { syncTrackerClient, updateJobFields, updateProject } from '../../data/mutations'
import { asiguraPartener, usePartners } from '../../data/comercial'
import { toNum } from '../../lib/format'
import { toast } from '../../components/Toast'
import { GhostButton, Modal, PrimaryButton } from '../../components/ui'

const field =
  'mt-1 h-10 w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row font-normal text-ink-1 transition-colors duration-[120ms] ease-std hover:border-line-3 focus:border-accent'
const lbl = 'block text-sub font-semibold text-ink-2'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))
const numRo = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2, useGrouping: false })

export function Editare({
  p,
  job,
  clienti,
  patchEntity,
  onClose,
  onSaved,
  cuProcent = false,
}: {
  p: ProjectWithKpis
  job: JobWithKpis | undefined
  /** job fără tracker cu prețuri: cât e executat se scrie de mână */
  cuProcent?: boolean
  /** clienții deja folosiți, ca sugestii */
  clienti: string[]
  patchEntity: (patch: EntityPatch) => void
  onClose: () => void
  /** după salvare: trackerul se recitește (subcontractorul, numele) */
  onSaved: () => void
}) {
  const [nume, setNume] = useState(p.name)
  const [client, setClient] = useState(p.client ?? '')
  const [start, setStart] = useState(p.start_date ?? '')
  const [end, setEnd] = useState(p.end_date ?? '')
  const [mic, setMic] = useState(p.is_small)
  const [jNume, setJNume] = useState(job?.name ?? '')
  const [jVal, setJVal] = useState(job ? numRo(Number(job.value)) : '')
  const [jStart, setJStart] = useState(job?.start_date ?? '')
  const [jEnd, setJEnd] = useState(job?.end_date ?? '')
  const [jSub, setJSub] = useState(job?.subcontractor ?? '')
  const [jPct, setJPct] = useState(job ? String(Math.round(Number(job.done_pct) * 1000) / 10).replace('.', ',') : '')
  const pctNr = jPct.trim() === '' ? 0 : toNum(jPct)
  const [jOre, setJOre] = useState(job?.planned_hours != null ? numRo(Number(job.planned_hours)) : '')
  const oreNr = jOre.trim() === '' ? null : toNum(jOre)
  const okOre = /^[\d.,\s]*$/.test(jOre) && (oreNr === null || (Number.isFinite(oreNr) && oreNr >= 0))
  const okPct = !cuProcent || (/^[\d.,\s]*$/.test(jPct) && Number.isFinite(pctNr) && pctNr >= 0 && pctNr <= 100)
  const [busy, setBusy] = useState(false)
  // listele din Comercial: clientul și subcontractorul se aleg de acolo; un nume nou intră în listă la salvare
  const parteneri = usePartners()
  const dinLista = (kind: 'client' | 'subcontractor', extra: string[]) => {
    // numele din Comercial au întâietate; același nume scris altfel nu apare de două ori
    const unice = new Map<string, string>()
    for (const n of [...parteneri.filter((x) => x.kind === kind).map((x) => x.name), ...extra]) {
      const k = n.trim().toLocaleLowerCase('ro')
      if (k && !unice.has(k)) unice.set(k, n.trim())
    }
    return [...unice.values()].sort((a, b) => a.localeCompare(b, 'ro'))
  }
  const listaClienti = dinLista('client', clienti)
  const listaSub = dinLista('subcontractor', p.jobs.flatMap((j) => (j.subcontractor?.trim() ? [j.subcontractor.trim()] : [])))

  const okP = nume.trim() !== '' && (!start || !end || end >= start)
  const okJ = !job || (jNume.trim() !== '' && !!jStart && !!jEnd && jEnd >= jStart && okPct && okOre)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!okP || !okJ) return
    setBusy(true)
    try {
      const pNou = { name: nume.trim(), client: client.trim() || null, start_date: start || null, end_date: end || null, is_small: mic }
      if (
        pNou.name !== p.name ||
        pNou.client !== (p.client ?? null) ||
        pNou.start_date !== (p.start_date ?? null) ||
        pNou.end_date !== (p.end_date ?? null) ||
        pNou.is_small !== p.is_small
      ) {
        await updateProject(p.id, {
          name: pNou.name,
          client: pNou.client ?? '',
          billingMode: p.billing_mode === 'lunara' ? 'lunara' : 'stadii_fizice',
          startDate: start,
          endDate: end,
          isSmall: mic,
        })
        patchEntity({ kind: 'project', id: p.id, patch: pNou })
        if (pNou.client && pNou.client !== (p.client ?? null)) {
          await syncTrackerClient(p.id, pNou.client)
          await asiguraPartener(parteneri, pNou.client, 'client')
        }
      }
      if (job) {
        const jNou = {
          name: jNume.trim(),
          value: toNum(jVal) || 0,
          start_date: jStart,
          end_date: jEnd,
          subcontractor: jSub.trim() || null,
          done_pct: cuProcent ? pctNr / 100 : Number(job.done_pct),
          planned_hours: oreNr,
        }
        if (
          jNou.name !== job.name ||
          jNou.value !== Number(job.value) ||
          jNou.start_date !== job.start_date ||
          jNou.end_date !== job.end_date ||
          jNou.subcontractor !== (job.subcontractor ?? null) ||
          jNou.done_pct !== Number(job.done_pct) ||
          jNou.planned_hours !== (job.planned_hours === null ? null : Number(job.planned_hours))
        ) {
          await updateJobFields(job.id, job.name, {
            name: jNou.name,
            value: jNou.value,
            startDate: jStart,
            endDate: jEnd,
            subcontractor: jSub,
            donePct: jNou.done_pct,
            plannedHours: jNou.planned_hours,
          })
          patchEntity({ kind: 'job', id: job.id, patch: jNou })
          if (jNou.subcontractor && jNou.subcontractor !== (job.subcontractor ?? null)) await asiguraPartener(parteneri, jNou.subcontractor, 'subcontractor')
        }
      }
      onSaved()
    } catch (err) {
      toast(`Nu s-a salvat: ${errMsg(err)}`)
      setBusy(false)
    }
  }

  return (
    <Modal title="Editează" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="mb-2 text-card font-semibold text-ink-1">Proiect</legend>
          <label className={lbl}>
            Nume proiect
            <input autoFocus value={nume} onChange={(e) => setNume(e.target.value)} className={field} />
          </label>
          <label className={lbl}>
            Client
            <input
              value={client}
              onChange={(e) => setClient(e.target.value)}
              list="clienti-folositi"
              placeholder="fără client"
              className={field}
            />
            <datalist id="clienti-folositi">
              {listaClienti.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={lbl}>
              Început
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
            </label>
            <label className={lbl}>
              Sfârșit
              <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} className={field} />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-row text-ink-2">
            <input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} className="h-4 w-4 accent-accent" />
            Proiect mic
          </label>
        </fieldset>

        {job && (
          <fieldset className="space-y-3 border-t border-line-2 pt-4">
            <legend className="sr-only">Job</legend>
            <p className="text-card font-semibold text-ink-1">Job</p>
            <label className={lbl}>
              Nume job
              <input value={jNume} onChange={(e) => setJNume(e.target.value)} className={field} />
            </label>
            <label className={lbl}>
              Valoare (lei)
              <input value={jVal} onChange={(e) => setJVal(e.target.value)} inputMode="decimal" className={`${field} tabular-nums`} />
            </label>
            {cuProcent && (
              <label className={lbl}>
                Executat (%)
                <input
                  value={jPct}
                  onChange={(e) => setJPct(e.target.value)}
                  inputMode="decimal"
                  aria-invalid={!okPct}
                  className={`${field} tabular-nums ${okPct ? '' : '!border-neg'}`}
                />
                {!okPct && (
                  <span role="alert" className="mt-1 block text-sub font-normal text-neg">
                    Între 0 și 100.
                  </span>
                )}
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className={lbl}>
                Început
                <input type="date" value={jStart} onChange={(e) => setJStart(e.target.value)} className={field} />
              </label>
              <label className={lbl}>
                Sfârșit
                <input type="date" value={jEnd} min={jStart || undefined} onChange={(e) => setJEnd(e.target.value)} className={field} />
              </label>
            </div>
            <label className={lbl}>
              Ore planificate
              <input
                value={jOre}
                onChange={(e) => setJOre(e.target.value)}
                inputMode="decimal"
                aria-invalid={!okOre}
                className={`${field} tabular-nums ${okOre ? '' : '!border-neg'}`}
              />
              {!okOre && (
                <span role="alert" className="mt-1 block text-sub font-normal text-neg">
                  Doar cifre, în ore.
                </span>
              )}
            </label>
            <label className={lbl}>
              Subcontractor
              <input value={jSub} onChange={(e) => setJSub(e.target.value)} list="subcontractori-lista" placeholder="fără subcontractor" className={field} />
              <datalist id="subcontractori-lista">
                {listaSub.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </fieldset>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <GhostButton onClick={onClose}>Renunță</GhostButton>
          <PrimaryButton type="submit" disabled={!okP || !okJ || busy}>
            {busy ? 'Se salvează…' : 'Salvează'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  )
}

// Alertele „Necesită atenție" — regulile care spun ce e de făcut săptămâna asta.
// Pur și testabil: primește arborele de proiecte și întoarce o listă de alerte,
// fiecare cu locul în care se rezolvă (proiect/job/task + fila). Navigarea o
// face ecranul, nu regula.
import type { ProjectWithKpis } from '../data/projects'
import { jobTargetInvoiceDate } from '../data/projects'
import type { VariationRow } from '../data/variations'
import { outstandingAgeDays } from './kpi'
import { dataRo, lei, pct, zile } from '../lib/format'
import type { Selection } from '../lib/selection'

export type AlertTone = 'red' | 'amber' | 'blue'

/** Fila proiectului în care se rezolvă alerta. */
export type AlertTab = 'prezentare' | 'costuri' | 'variatii' | 'program'

export interface Alert {
  tone: AlertTone
  text: string
  action: string
  sel: Selection
  tab: AlertTab
}

/** Cel mult atâtea alerte: lista e un ordin de priorități, nu un raport. */
const MAX_ALERTS = 5

/**
 * Regulile, în ordinea în care dor: bani pierduți, apoi bani care întârzie,
 * apoi termene depășite, apoi abaterile de la planul promis clientului.
 */
export function buildAlerts(
  projects: ProjectWithKpis[],
  variations: VariationRow[],
  today: string
): Alert[] {
  const out: Alert[] = []
  const active = projects.filter((p) => p.active)

  // 1. proiecte care pierd bani: costul a depășit bugetul câștigat
  for (const p of active) {
    if (p.kpis.costVariance < 0 && p.kpis.donePct > 0) {
      const allowable = p.kpis.costVariance + p.kpis.actualCost
      const overPct = allowable > 0 ? Math.abs(p.kpis.costVariance) / allowable : 0
      out.push({
        tone: 'red',
        text: `${p.name} pierde bani: costul e cu ${pct(overPct)} peste cât ar fi trebuit la ${pct(p.kpis.donePct)} realizat.`,
        action: 'Vezi costurile →',
        sel: { projectId: p.id },
        tab: 'costuri',
      })
    }
  }

  // 2. variații care așteaptă răspunsul clientului de prea mult timp
  const byId = new Map(projects.map((p) => [p.id, p.name]))
  for (const v of variations) {
    if (v.status !== 'in_asteptare') continue
    const days = outstandingAgeDays(v.submitted_date, today) ?? 0
    if (days < 7) continue
    out.push({
      tone: 'amber',
      text: `${v.ref} · ${lei(v.amount)} pe ${byId.get(v.project_id) ?? 'proiect'} așteaptă răspunsul clientului de ${zile(days)}.`,
      action: 'Urmărește clientul →',
      sel: { projectId: v.project_id },
      tab: 'variatii',
    })
  }

  // 3. ținte de facturare depășite — ținta jobului o dată, nu o dată pe task
  for (const p of active) {
    for (const j of p.jobs) {
      const jobTarget = jobTargetInvoiceDate(j)
      if (jobTarget && jobTarget < today) {
        out.push({
          tone: 'amber',
          text: `${j.name} (${p.name}) trebuia facturat pe ${dataRo(jobTarget)}.`,
          action: 'Deschide jobul →',
          sel: { projectId: p.id, jobId: j.id },
          tab: 'prezentare',
        })
      }
      for (const t of j.tasks) {
        // taskurile fără țintă proprie moștenesc jobul; nu le anunțăm din nou
        if (!t.target_invoice_date || t.target_invoice_date >= today) continue
        out.push({
          tone: 'amber',
          text: `${t.name} (${j.name}) trebuia facturat pe ${dataRo(t.target_invoice_date)}.`,
          action: 'Deschide taskul →',
          sel: { projectId: p.id, jobId: j.id, taskId: t.id },
          tab: 'prezentare',
        })
      }
    }
  }

  // 4. joburi care au depășit planul INIȚIAL promis clientului
  for (const p of active) {
    for (const j of p.jobs) {
      const slip = j.kpis.baselineSlipDays
      if (slip === null || slip < 7) continue
      out.push({
        tone: 'blue',
        text: `${j.name} a depășit planul inițial cu ${zile(slip)} (${p.name}).`,
        action: 'Vezi programul →',
        sel: { projectId: p.id, jobId: j.id },
        tab: 'program',
      })
    }
  }

  return out.slice(0, MAX_ALERTS)
}

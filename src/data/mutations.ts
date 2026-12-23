// Scrieri în Supabase folosite de ecranele de birou.
// Ștergerile de aici sunt permise: ating DOAR rânduri create de acest proiect
// (curățenia unui proiect abia creat, la eșec de salvare).
import { supabase } from '../lib/supabase'
import type { CostCategory, CostRow } from './projects'
import { parseUsage, type ProjectUsage } from '../domain/projectUsage'

/**
 * Adaugă un cost real pe un job (formularul „Adaugă cost").
 * Întoarce rândul creat, ca UI-ul să-l poată insera local (patch optimist) în loc
 * să re-citească tot arborele — altfel operația asta ar încetini pe măsură ce se
 * adună istoricul de costuri.
 */
export async function addCostEntry(
  jobId: string,
  entry: { category: CostCategory; amount: number; description: string; entryDate: string }
): Promise<CostRow> {
  const { data, error } = await supabase
    .from('cvr_cost_entries')
    .insert({
      job_id: jobId,
      category: entry.category,
      amount: entry.amount,
      description: entry.description || null,
      entry_date: entry.entryDate,
    })
    .select('id, category, amount, description, entry_date')
    .single()
  if (error) throw error
  return data as CostRow
}

/** Șterge un cost înregistrat greșit. */
export async function deleteCostEntry(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_cost_entries').delete().eq('id', id)
  if (error) throw error
}

// ── Editarea proiectului ─────────────────────────────────────────────────
// Legătura cu P&L-ul (lista `proiecte`) o ține DOAR baza de date (brief 34 + 59):
//  - proiect nou: regula `cvr_sync_pnl_proiect` leagă un proiect P&L cu același
//    nume sau creează unul;
//  - redenumire: aceeași regulă redenumește proiectul P&L și toate plățile /
//    încasările lui, iar o altă regulă (`_split_rename_project`) și părțile din
//    plățile împărțite pe proiecte;
//  - închidere / redeschidere: aceeași regulă închide / redeschide proiectul P&L;
//  - ștergere: `cvr_close_pnl_proiect` șterge proiectul P&L dacă nu-l folosește
//    nimic, altfel doar îl închide.
// Înainte de brief 59 aplicația făcea toate acestea A DOUA OARĂ (funcția
// `syncPnl`, plus o inserare în `proiecte` la proiect nou). Rezultatul: fiecare
// proiect nou apărea de DOUĂ ori în P&L (dovedit 12 nov 2026, Petrachioaia), iar
// un utilizator CVR care nu e și utilizator P&L primea o eroare. Acum aplicația
// nu mai scrie nimic în tabelele P&L.

export interface ProjectPatch {
  name: string
  client: string
  billingMode: 'stadii_fizice' | 'lunara'
  startDate: string
  endDate: string
  isSmall: boolean
}

export async function updateProject(id: string, p: ProjectPatch): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update({
      name: p.name,
      client: p.client || null,
      billing_mode: p.billingMode,
      start_date: p.startDate || null,
      end_date: p.endDate || null,
      is_small: p.isSmall,
    })
    .eq('id', id)
  if (error) throw error
  // redenumirea ajunge în P&L prin regula din baza de date (vezi mai sus)
}

/**
 * Persistă ordinea (drag & drop) într-o SINGURĂ cerere, prin RPC tranzacțional.
 * Varianta veche trimitea câte un UPDATE pe rând: dacă pica cererea a 7-a dintr-a
 * 15, ordinea rămânea salvată pe jumătate, fără ca cineva să afle.
 */
async function setOrder(table: 'projects' | 'jobs' | 'tasks', idsInOrder: string[]): Promise<void> {
  if (idsInOrder.length === 0) return
  const { error } = await supabase.rpc('cvr_set_sort_order', {
    p_table: table,
    p_ids: idsInOrder,
  })
  if (error) throw error
}

/** Persistă ordinea manuală (drag & drop) a proiectelor. */
export async function setProjectsOrder(idsInOrder: string[]): Promise<void> {
  await setOrder('projects', idsInOrder)
}

/** Persistă ordinea joburilor în cadrul unui proiect (drag & drop în coloană). */
export async function setJobsOrder(idsInOrder: string[]): Promise<void> {
  await setOrder('jobs', idsInOrder)
}

/** O singură celulă de buget a unui job (editare inline în „Buget vs cost"). */
export async function updateJobBudget(
  jobId: string,
  category: CostCategory,
  amount: number
): Promise<void> {
  const { error } = await supabase
    .from('cvr_job_budgets')
    .upsert({ job_id: jobId, category, amount }, { onConflict: 'job_id,category' })
  if (error) throw error
}

/**
 * Finalizează (închide) / reactivează proiectul (bucket-ul „Finalizate").
 * P&L-ul și HR-ul urmează singure: P&L-ul prin regula din baza de date, HR-ul
 * pentru că folosește același tabel `projects`.
 */
export async function setProjectActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('projects').update({ active }).eq('id', id)
  if (error) throw error
}

/**
 * Ce are proiectul în P&L și în HR (doar numere), ÎNAINTE de ștergere.
 * Dacă are ceva, ecranul propune „Închide proiectul" în loc de ștergere.
 * Funcția bazei de date merge pentru orice utilizator de birou al CVR-ului,
 * chiar dacă nu are acces la P&L (nu întoarce sume sau nume).
 */
export async function fetchProjectUsage(id: string): Promise<ProjectUsage> {
  const { data, error } = await supabase.rpc('cvr_project_usage', { p_project_id: id })
  if (error) throw error
  return parseUsage(data)
}

/**
 * Șterge complet proiectul din CVR (cascade: joburi, taskuri, livrabile,
 * costuri, facturare, raportări). Se cheamă DOAR după `fetchProjectUsage` a
 * arătat că proiectul nu are nimic în P&L sau HR. Proiectul dispare și din HR
 * (același tabel) și din P&L (regula `cvr_close_pnl_proiect` îl șterge; dacă
 * între timp a apărut ceva pe numele lui, doar îl închide). Dacă HR-ul a pus
 * între timp o zi pe proiect, baza de date refuză ștergerea.
 */
export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id)
  if (error) throw error
}

/**
 * Situația de lucrări a unui JOB (Situație probată → Certificat → Facturat →
 * Încasat). Facturarea stă pe job (0017); totalul proiectului e suma joburilor.
 * Upsert: dacă jobul n-are încă rând de facturare, se creează la prima editare.
 */
export async function updateJobBilling(
  jobId: string,
  b: { depus: number; certificat: number; facturat: number; incasat: number },
  dataFacturii?: string | null
): Promise<void> {
  const row: Record<string, unknown> = { job_id: jobId, ...b }
  // se trimite doar când apelantul chiar o schimbă (undefined = las-o cum e)
  if (dataFacturii !== undefined) row.data_facturii = dataFacturii
  const { error } = await supabase
    .from('cvr_job_billing')
    .upsert(row, { onConflict: 'job_id' })
  if (error) throw error
}

/**
 * Data-țintă de facturare a jobului (0020). Upsert pe job_id, ca situația să
 * existe chiar dacă jobul n-a fost încă facturat.
 */
export async function updateJobTargetInvoiceDate(
  jobId: string,
  date: string | null
): Promise<void> {
  const { error } = await supabase
    .from('cvr_job_billing')
    .upsert({ job_id: jobId, target_invoice_date: date }, { onConflict: 'job_id' })
  if (error) throw error
}

/** Garanția de bună execuție reținută de client, în procente (0019). */
export async function updateProjectRetention(id: string, retentiePct: number): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update({ retentie_pct: retentiePct })
    .eq('id', id)
  if (error) throw error
}

// ── Editarea joburilor ────────────────────────────────────────────────────
export async function updateJob(
  id: string,
  j: { name: string; startDate: string; endDate: string },
  budgets: Record<CostCategory, number>
): Promise<void> {
  const { error } = await supabase
    .from('jobs')
    .update({ name: j.name, start_date: j.startDate, end_date: j.endDate })
    .eq('id', id)
  if (error) throw error
  const rows = Object.entries(budgets).map(([category, amount]) => ({
    job_id: id,
    category,
    amount,
  }))
  const { error: bErr } = await supabase
    .from('cvr_job_budgets')
    .upsert(rows, { onConflict: 'job_id,category' })
  if (bErr) throw bErr
}

export async function deleteJob(id: string): Promise<void> {
  const { error } = await supabase.from('jobs').delete().eq('id', id)
  if (error) throw error
}

/** Adaugă un job nou pe un proiect EXISTENT. Întoarce id-ul, ca UI-ul să îl poată selecta. */
export async function addJob(
  projectId: string,
  j: { name: string; startDate: string; endDate: string },
  budgets: Record<CostCategory, number>,
  sortOrder: number
): Promise<string> {
  const { data, error } = await supabase
    .from('jobs')
    .insert({
      project_id: projectId,
      name: j.name,
      start_date: j.startDate,
      end_date: j.endDate,
      sort_order: sortOrder,
    })
    .select('id')
    .single()
  if (error) throw error
  const rows = Object.entries(budgets)
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({ job_id: data.id as string, category, amount }))
  if (rows.length > 0) {
    const { error: bErr } = await supabase.from('cvr_job_budgets').insert(rows)
    if (bErr) throw bErr
  }
  return data.id as string
}

// ── Mutații ÎNGUSTE de date (Gantt + editare inline) ─────────────────────
// Separate deliberat de updateJob: barele din Gantt scriu DOAR datele, fără
// să tragă după ele bugetele sau alte câmpuri.

/** Valoarea contractată a jobului și cât e executat din el (0039). */
export async function updateJobValue(
  id: string,
  patch: { value?: number; donePct?: number }
): Promise<void> {
  const row: Record<string, number> = {}
  if (patch.value !== undefined) row.value = patch.value
  if (patch.donePct !== undefined) row.done_pct = Math.min(Math.max(patch.donePct, 0), 1)
  const { error } = await supabase.from('jobs').update(row).eq('id', id)
  if (error) throw error
}

/** Doar fereastra de plan a unui job. NU atinge bugetele (spre deosebire de updateJob). */
export async function updateJobDates(id: string, startDate: string, endDate: string): Promise<void> {
  const { error } = await supabase
    .from('jobs')
    .update({ start_date: startDate, end_date: endDate })
    .eq('id', id)
  if (error) throw error
}


// ── Duplicare (joburile similare se copiază, nu se rescriu) ──────────────
// Copia pornește de la zero: 0% realizat.

export async function duplicateJob(
  projectId: string,
  job: {
    name: string
    start_date: string
    end_date: string
    value: number
    donePct: number
    budgets: Record<CostCategory, number>
  },
  sortOrder: number
): Promise<void> {
  const { data, error } = await supabase
    .from('jobs')
    .insert({
      project_id: projectId,
      name: `${job.name} (copie)`,
      start_date: job.start_date,
      end_date: job.end_date,
      value: job.value,
      // copia pornește de la zero: valoarea se păstrează, progresul nu
      done_pct: 0,
      sort_order: sortOrder,
    })
    .select('id')
    .single()
  if (error) throw error
  const jobId = data.id as string

  const budgetRows = Object.entries(job.budgets)
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({ job_id: jobId, category, amount }))
  if (budgetRows.length > 0) {
    const { error: bErr } = await supabase.from('cvr_job_budgets').insert(budgetRows)
    if (bErr) throw bErr
  }

}

// ── Crearea unui proiect nou (wizard-ul Configurare) ─────────────────────
export interface NewJob {
  name: string
  startDate: string
  endDate: string
  /** valoarea contractată a jobului, lei (0039 — jobul e frunza) */
  value: number
  budgets: Record<CostCategory, number>
}

export interface NewProject {
  name: string
  client: string
  billingMode: 'stadii_fizice' | 'lunara'
  startDate: string
  endDate: string
  isSmall: boolean
  jobs: NewJob[]
}

/**
 * Salvează întregul arbore al proiectului nou.
 * Inserările sunt secvențiale (proiect → joburi → bugete); dacă un pas eșuează,
 * proiectul deja creat se șterge (cascade), ca să nu rămână un proiect pe
 * jumătate configurat.
 */
export async function createProject(p: NewProject): Promise<string> {
  const contractValue = p.jobs.reduce((s, j) => s + j.value, 0)

  const { data: proj, error: projErr } = await supabase
    .from('projects')
    .insert({
      name: p.name,
      client: p.client || null,
      billing_mode: p.billingMode,
      contract_value: contractValue,
      start_date: p.startDate || null,
      end_date: p.endDate || null,
      is_small: p.isSmall,
    })
    .select('id')
    .single()
  if (projErr) throw projErr
  const projectId = proj.id as string

  try {
    for (const [ji, job] of p.jobs.entries()) {
      const { data: jobRow, error: jobErr } = await supabase
        .from('jobs')
        .insert({
          project_id: projectId,
          name: job.name,
          start_date: job.startDate,
          end_date: job.endDate,
          value: job.value,
          sort_order: ji + 1,
        })
        .select('id')
        .single()
      if (jobErr) throw jobErr
      const jobId = jobRow.id as string

      const budgetRows = Object.entries(job.budgets)
        .filter(([, amount]) => amount > 0)
        .map(([category, amount]) => ({ job_id: jobId, category, amount }))
      if (budgetRows.length > 0) {
        const { error: budErr } = await supabase.from('cvr_job_budgets').insert(budgetRows)
        if (budErr) throw budErr
      }

    }

    // facturarea stă pe joburi (0017) și se creează la prima editare (upsert),
    // deci nu mai e nimic de inițializat aici

    // P&L: NIMIC de făcut aici. Regula din baza de date a creat (sau a legat)
    // deja proiectul P&L în momentul inserării în `projects` (brief 59).
  } catch (err) {
    // curățenie: cascade șterge tot ce s-a apucat să creeze; regula
    // `cvr_close_pnl_proiect` șterge și proiectul P&L abia creat (nu are rânduri)
    const { error: cleanupErr } = await supabase.from('projects').delete().eq('id', projectId)
    if (cleanupErr) {
      // dacă nici curățenia nu merge, spunem explicit că a rămas un proiect pe jumătate
      throw new Error(
        `${(err as Error).message} — în plus, curățenia a eșuat (${cleanupErr.message}); ` +
          `proiectul "${p.name}" poate exista incomplet și trebuie șters manual`
      )
    }
    throw err
  }

  return projectId
}

/**
 * Orele de manoperă alocate unui proiect (0023). Gol = fără plan, iar atunci
 * planul se însumează din joburi. Nu atinge P&L-ul: e un număr al CVR-ului.
 */
export async function updateProjectPlannedHours(
  id: string,
  hours: number | null
): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update({ planned_hours: hours })
    .eq('id', id)
  if (error) throw error
}

/** Orele alocate unui job (0023). Gol = se însumează planul taskurilor lui. */
export async function updateJobPlannedHours(id: string, hours: number | null): Promise<void> {
  const { error } = await supabase.from('jobs').update({ planned_hours: hours }).eq('id', id)
  if (error) throw error
}

/**
 * Job nou din pagina proiectului: nume, valoare și perioadă. Valoarea se adaugă
 * la contractul proiectului (contractul = suma joburilor). Întoarce id-ul jobului.
 */
export async function addProjectJob(
  projectId: string,
  j: { name: string; value: number; startDate: string; endDate: string },
): Promise<string> {
  const { data: last } = await supabase
    .from('jobs')
    .select('sort_order')
    .eq('project_id', projectId)
    .order('sort_order', { ascending: false })
    .limit(1)
  const { data, error } = await supabase
    .from('jobs')
    .insert({
      project_id: projectId,
      name: j.name,
      value: j.value,
      start_date: j.startDate,
      end_date: j.endDate,
      sort_order: ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1,
    })
    .select('id')
    .single()
  if (error) throw error
  if (j.value > 0) {
    const { data: p, error: pErr } = await supabase.from('projects').select('contract_value').eq('id', projectId).single()
    if (pErr) throw pErr
    const { error: uErr } = await supabase
      .from('projects')
      .update({ contract_value: Math.round((Number(p.contract_value) + j.value) * 100) / 100 })
      .eq('id', projectId)
    if (uErr) throw uErr
  }
  return data.id as string
}

/** Jobul finalizat (data de acum) sau redeschis (null). */
export async function setJobCompleted(id: string, completedAt: string | null): Promise<void> {
  const { error } = await supabase.from('jobs').update({ completed_at: completedAt }).eq('id', id)
  if (error) throw error
}

/**
 * Editarea jobului din fereastra „Editează" (sugestia lui Alex, 18.12): nume,
 * valoare, perioadă, subcontractor. Trackerul jobului primește același
 * subcontractor (pastila, banii, Situații) și numele nou pe documente.
 */
export async function updateJobFields(
  id: string,
  oldName: string,
  j: { name: string; value: number; startDate: string; endDate: string; subcontractor: string; donePct?: number; plannedHours?: number | null }
): Promise<void> {
  const sub = j.subcontractor.trim() || null
  const row: Record<string, string | number | null> = { name: j.name, value: j.value, start_date: j.startDate, end_date: j.endDate, subcontractor: sub }
  if (j.donePct !== undefined) row.done_pct = Math.min(Math.max(j.donePct, 0), 1)
  if (j.plannedHours !== undefined) row.planned_hours = j.plannedHours
  const { error } = await supabase
    .from('jobs')
    .update(row)
    .eq('id', id)
  if (error) throw error
  const { data, error: tErr } = await supabase.from('cvr_trackers').select('id, config').eq('job_id', id)
  if (tErr) throw tErr
  for (const t of data ?? []) {
    const c = (t.config ?? {}) as Record<string, unknown>
    const next = { ...c }
    if ('sub' in c) next.sub = sub ?? ''
    if (c.job === oldName) next.job = j.name
    if (next.sub === c.sub && next.job === c.job) continue
    const { error: uErr } = await supabase.from('cvr_trackers').update({ config: next }).eq('id', t.id)
    if (uErr) throw uErr
  }
}

/**
 * Clientul schimbat în „Editează" ajunge și pe trackerele proiectului, ca
 * situația tipărită să arate același nume ca proiectul și ca lista din Comercial.
 */
export async function syncTrackerClient(projectId: string, client: string): Promise<void> {
  const { data, error } = await supabase.from('cvr_trackers').select('id, config').eq('project_id', projectId)
  if (error) throw error
  for (const t of data ?? []) {
    const c = (t.config ?? {}) as Record<string, unknown>
    if (!('client' in c) || c.client === client) continue
    const { error: uErr } = await supabase.from('cvr_trackers').update({ config: { ...c, client } }).eq('id', t.id)
    if (uErr) throw uErr
  }
}

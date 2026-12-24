// Modulul „Situații" (0055): toate situațiile de lucrări, cu banii lor.
//  · cvr_measurements (+ stare): situațiile de pe trackerele cu prețuri
//  · cvr_sit_manual: situații scrise ca cifre, pe joburile fără tracker cu prețuri
//  · cvr_sit_miscari, cvr_sit_alocari: plăți și deduceri pe partener, și pe ce situații s-au așezat
//  · cvr_sit_garantii: procentul de garanție, pe job și parte
// Partenerul e un nume: clientul proiectului (projects.client) sau
// subcontractorul jobului (jobs.subcontractor).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sitOf as sitFundatii, type FConfig } from '../domain/fundatii'
import { sitOf as sitGalerie, type GConfig } from '../domain/galerie'
import { sitOf as sitPozitii, type PConfig } from '../domain/pozitii'
import { contract, contracteIn, r2, valMas, type Measurement, type SitModel } from '../domain/situatii'
import {
  aduna,
  cheiePartener,
  baniClient,
  cheie,
  cifre,
  docDinPnl,
  gasesteInPnl,
  fin,
  lucrariMas,
  produsModel,
  stareSit,
  type Alocare,
  type BaniClient,
  type Cifre,
  type Fin,
  type FinRow,
  type Miscare,
  type PnlFactura,
  type Side,
  type Sit,
  type Stare,
} from '../domain/sitfin'
import { valuesOf, type Cell } from '../domain/trackerV2'
import { ADIT, platite, toAdit } from './fundatii'
import type { ProjectWithKpis } from './projects'

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

type MasRow = Measurement & { tracker_id: string; stare: Stare; factura_nr: string | null; factura_data: string | null }
interface ManRow {
  id: string
  job_id: string
  party: Side
  nr: number
  sit_date: string
  lucrari: string | null
  valoare: number
  stare: Stare
  factura_nr: string | null
  factura_data: string | null
}

export interface SitRaw {
  trackers: { id: string; job_id: string | null; s: SitModel; mas: MasRow[] }[]
  manual: ManRow[]
  miscari: Miscare[]
  alocari: Alocare[]
  /** `${job}|${parte}` → procent */
  gar: Record<string, number>
  /** facturile din P&L pe proiectele legate; gol dacă P&L nu răspunde */
  pnl: PnlFactura[]
}

const KINDS = ['fundatii', 'pozitii', 'galerie']

async function fetchRaw(): Promise<SitRaw> {
  const [t, m, man, mis, alo, g] = await Promise.all([
    supabase.from('cvr_trackers').select('id, kind, job_id, config').in('kind', KINDS),
    supabase.from('cvr_measurements').select('id, tracker_id, party, nr, date_from, date_to, lines, adit, manual, stare, factura_nr, factura_data').order('nr'),
    supabase.from('cvr_sit_manual').select('id, job_id, party, nr, sit_date, lucrari, valoare, stare, factura_nr, factura_data').order('nr'),
    supabase.from('cvr_sit_miscari').select('id, party, partener, kind, data, document, suma').order('data'),
    supabase.from('cvr_sit_alocari').select('id, miscare_id, measurement_id, manual_id, suma'),
    supabase.from('cvr_sit_garantii').select('job_id, party, pct'),
  ])
  for (const r of [t, m, man, mis, alo, g]) if (r.error) throw r.error
  const trs = (t.data ?? []) as { id: string; kind: string; job_id: string | null; config: unknown }[]
  const mas = (m.data ?? []) as MasRow[]

  const per = await Promise.all(
    trs.map(async (tr) => {
      const [c, a] = await Promise.all([
        supabase.from('cvr_tracker_cells').select('row_key, work_date, qty').eq('tracker_id', tr.id).limit(50000),
        supabase.from('cvr_tracker_rows').select(ADIT).eq('tracker_id', tr.id).eq('grp', 'adi').order('sort_order'),
      ])
      if (c.error) throw c.error
      if (a.error) throw a.error
      const cells = ((c.data ?? []) as Cell[]).map((z) => ({ ...z, qty: Number(z.qty) }))
      const adit = platite((a.data ?? []).map(toAdit))
      const mine = mas.filter((x) => x.tracker_id === tr.id)
      const v = valuesOf(cells)
      const s =
        tr.kind === 'galerie'
          ? sitGalerie(tr.config as GConfig, v, adit, mine, [])
          : tr.kind === 'pozitii'
            ? sitPozitii({ cfg: tr.config as PConfig, v, mas: mine, plati: [], adit })
            : sitFundatii({ cfg: tr.config as FConfig, v, mas: mine, plati: [], adit })
      return { id: tr.id, job_id: tr.job_id, s, mas: mine }
    })
  )

  const gar: Record<string, number> = {}
  for (const r of g.data ?? []) gar[`${r.job_id}|${r.party}`] = Number(r.pct) || 0
  // P&L e doar citit; dacă nu răspunde, Situațiile merg mai departe fără el
  const f = await supabase.rpc('cvr_pnl_facturi')
  const pnl: PnlFactura[] = f.error
    ? []
    : ((f.data ?? []) as { project_id: string; party: Side; partener: string | null; nr_factura: string; suma: number; data: string | null; data_plata: string | null; status: string | null }[]).map((x) => ({
        projectId: x.project_id,
        party: x.party,
        partener: x.partener ?? '',
        nr: x.nr_factura,
        suma: Number(x.suma) || 0,
        data: x.data,
        dataPlata: x.data_plata,
        status: x.status ?? '',
      }))
  return {
    pnl,
    trackers: per,
    manual: ((man.data ?? []) as ManRow[]).map((x) => ({ ...x, valoare: Number(x.valoare) })),
    miscari: ((mis.data ?? []) as Miscare[]).map((x) => ({ ...x, suma: Number(x.suma) })),
    alocari: (alo.data ?? []).map((a) => ({
      id: a.id as string,
      miscare_id: a.miscare_id as string,
      sit_id: (a.measurement_id ?? a.manual_id) as string,
      suma: Number(a.suma),
    })),
    gar,
  }
}

// ── ce văd ecranele ──────────────────────────────────────────────────────

export interface JobInfo {
  id: string
  name: string
  projectId: string
  /** „Client - Proiect", ca pe cardul de proiect */
  proiect: string
  client: string
  sub: string | null
  gata: boolean
  trackerId: string | null
  s: SitModel | null
  start: string
}

export interface Partener {
  key: string
  party: Side
  nume: string
}

export interface SitVM {
  jobs: Map<string, JobInfo>
  sits: Sit[]
  miscari: Miscare[]
  parteneri: Partener[]
  fin: (party: Side, partener: string) => Fin
  /** rândul de bani al unei situații semnate */
  row: (s: Sit) => FinRow | undefined
  cifre: (jobId: string, party: Side) => Cifre | null
  total: (jobIds: string[]) => Record<Side, Cifre>
  gar: (jobId: string, party: Side) => number
  /** factura situației, așa cum o are P&L; `inregistrata` = încasarea sau plata e deja trecută aici */
  pnl: (s: Sit) => { f: PnlFactura; inregistrata: boolean } | undefined
}

const titluProiect = (p: ProjectWithKpis) => (p.client ? `${p.client} - ${p.name}` : p.name)

export function compune(raw: SitRaw, projects: ProjectWithKpis[]): SitVM {
  const byJobTracker = new Map(raw.trackers.filter((t) => t.job_id).map((t) => [t.job_id!, t]))
  const jobs = new Map<string, JobInfo>()
  const jobRows = new Map<string, ProjectWithKpis['jobs'][number]>()
  for (const p of projects)
    for (const j of p.jobs) {
      const t = byJobTracker.get(j.id)
      jobRows.set(j.id, j)
      jobs.set(j.id, {
        id: j.id,
        name: j.name,
        projectId: p.id,
        proiect: titluProiect(p),
        client: p.client?.trim() || p.name,
        sub: j.subcontractor?.trim() || t?.s.head.sub?.trim() || null,
        gata: !!j.completed_at,
        trackerId: t?.id ?? null,
        s: t?.s ?? null,
        start: t?.s.head.start || j.start_date,
      })
    }

  const sits: Sit[] = []
  for (const t of raw.trackers) {
    const j = t.job_id ? jobs.get(t.job_id) : undefined
    if (!j) continue
    for (const x of t.mas)
      sits.push({
        id: x.id,
        src: 'mas',
        jobId: j.id,
        party: x.party,
        partener: x.party === 'client' ? j.client : (j.sub ?? 'Subcontractor'),
        nr: x.nr,
        date: x.date_to,
        val: valMas(t.s, x.party, x),
        stare: x.stare,
        lucrari: lucrariMas(t.s, x.party, x),
        text: null,
        facturaNr: x.factura_nr,
        facturaData: x.factura_data,
        contracte: x.party === 'sub' ? contracteIn(t.s, x) : [],
      })
  }
  for (const x of raw.manual) {
    const j = jobs.get(x.job_id)
    if (!j) continue
    sits.push({
      id: x.id,
      src: 'man',
      jobId: j.id,
      party: x.party,
      partener: x.party === 'client' ? j.client : (j.sub ?? 'Subcontractor'),
      nr: x.nr,
      date: x.sit_date,
      val: x.valoare,
      stare: x.stare,
      lucrari: [],
      text: x.lucrari,
      facturaNr: x.factura_nr,
      facturaData: x.factura_data,
    })
  }

  const garOf = (jobId: string, party: Side) => raw.gar[`${jobId}|${party}`] ?? 0
  const fins = new Map<string, Fin>()
  const finOf = (party: Side, partener: string) => {
    const k = cheiePartener(party, partener)
    let f = fins.get(k)
    if (!f) {
      f = fin(party, partener, sits, raw.miscari, raw.alocari, (s) => garOf(s.jobId, s.party))
      fins.set(k, f)
    }
    return f
  }

  const parteneri: Partener[] = []
  const vazut = new Set<string>()
  const noteaza = (party: Side, nume: string) => {
    const key = cheiePartener(party, nume)
    if (vazut.has(key)) return
    vazut.add(key)
    parteneri.push({ key, party, nume })
  }
  for (const s of sits) noteaza(s.party, s.partener)
  for (const m of raw.miscari) noteaza(m.party, m.partener)
  parteneri.sort((a, b) => (a.party === b.party ? a.nume.localeCompare(b.nume, 'ro') : a.party === 'sub' ? -1 : 1))

  const cifreOf = (jobId: string, party: Side): Cifre | null => {
    const j = jobs.get(jobId)
    if (!j) return null
    const ale = sits.filter((s) => s.jobId === jobId && s.party === party)
    if (party === 'sub' && !j.sub && ale.length === 0) return null
    let baza = { contract: 0, produs: 0 }
    if (j.s) baza = { contract: contract(j.s, party), produs: produsModel(j.s, party) }
    else if (party === 'client') {
      const r = jobRows.get(jobId)!
      const v = Number(r.value) || 0
      baza = { contract: v, produs: r2(v * Math.min(1, Math.max(0, Number(r.done_pct) || 0))) }
    }
    const partener = party === 'client' ? j.client : (j.sub ?? 'Subcontractor')
    return cifre(baza, ale, finOf(party, partener).rows.filter((r) => r.jobId === jobId))
  }

  return {
    jobs,
    sits,
    miscari: raw.miscari,
    parteneri,
    fin: finOf,
    row: (s) => finOf(s.party, s.partener).rows.find((r) => r.id === s.id),
    cifre: cifreOf,
    total: (ids) => ({
      client: aduna(ids.map((id) => cifreOf(id, 'client'))),
      sub: aduna(ids.map((id) => cifreOf(id, 'sub'))),
    }),
    gar: garOf,
    pnl: (s) => {
      const j = jobs.get(s.jobId)
      const f = j && gasesteInPnl(s, j.projectId, raw.pnl)
      if (!f) return undefined
      const doc = docDinPnl(f)
      return { f, inregistrata: raw.miscari.some((m) => m.party === s.party && m.document === doc && cheie(m.partener) === cheie(s.partener)) }
    },
  }
}

/** Banii beneficiarului pe un proiect, din aceleași cifre ca ecranul „Situații de lucrări". */
export function baniProiect(vm: SitVM, p: ProjectWithKpis, today: string): BaniClient {
  const ids = new Set(p.jobs.map((j) => j.id))
  const rows = vm.sits
    .filter((s) => s.party === 'client' && ids.has(s.jobId))
    .map((s) => vm.row(s))
    .filter((r): r is FinRow => !!r)
  const b = baniClient(vm.total([...ids]).client, rows, today)
  // proiect fără valori pe joburi: rămâne valoarea scrisă pe proiect
  return b.contract > 0 ? b : { ...b, contract: Number(p.contract_value) || 0 }
}

/**
 * Toate situațiile, un rând pe situație, pentru contabilitate și P&L.
 * Primul rând e capul de tabel. Banii sunt numere (lei fără TVA), nu text.
 */
export function randuriExport(vm: SitVM): (string | number)[][] {
  const out: (string | number)[][] = [['Proiect', 'Job', 'Parte', 'Partener', 'Nr.', 'Data', 'Valoare', 'Garanție', 'Factură', 'Stare']]
  const ord = [...vm.sits].sort((a, b) => {
    const ja = vm.jobs.get(a.jobId)!
    const jb = vm.jobs.get(b.jobId)!
    return ja.proiect.localeCompare(jb.proiect, 'ro') || ja.name.localeCompare(jb.name, 'ro') || a.party.localeCompare(b.party) || a.nr - b.nr
  })
  for (const s of ord) {
    const j = vm.jobs.get(s.jobId)!
    const r = vm.row(s)
    out.push([
      j.proiect,
      j.name,
      s.party === 'client' ? 'Beneficiar' : 'Subcontractor',
      s.partener,
      s.nr,
      s.date,
      s.val,
      r ? r.gar : 0,
      s.facturaNr ? `${s.facturaNr}${s.facturaData ? ` / ${s.facturaData}` : ''}` : '',
      stareSit(s, r).text,
    ])
  }
  return out
}

export function useSituatii(projects: ProjectWithKpis[]) {
  const [raw, setRaw] = useState<SitRaw | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setRaw(await fetchRaw())
      setError(null)
    } catch (e) {
      setError(msg(e))
    }
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  const vm = useMemo(() => (raw ? compune(raw, projects) : null), [raw, projects])
  return { vm, error, reload }
}

// ── scrieri ──────────────────────────────────────────────────────────────

const ziDupa = (iso: string) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Situație nouă pe un tracker cu prețuri. Se salvează ca ciornă. */
export async function addSitTracker(
  job: JobInfo,
  x: { party: Side; nr: number; date: string; lines: Record<string, number>; adit: Record<string, number>; dupa: string | null }
): Promise<string> {
  // baza cere și un început de perioadă: ziua de după situația dinainte
  let from = x.dupa ? ziDupa(x.dupa) : job.start
  if (from > x.date) from = x.date
  const { data, error } = await supabase
    .from('cvr_measurements')
    .insert({ tracker_id: job.trackerId, party: x.party, nr: x.nr, date_from: from, date_to: x.date, lines: x.lines, adit: x.adit, manual: true, stare: 'ciorna' })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

/** Situație scrisă ca cifre (job fără tracker cu prețuri). Se salvează ca ciornă. */
export async function addSitManual(
  jobId: string,
  x: { party: Side; nr: number; date: string; lucrari: string; valoare: number }
): Promise<string> {
  const { data, error } = await supabase
    .from('cvr_sit_manual')
    .insert({ job_id: jobId, party: x.party, nr: x.nr, sit_date: x.date, lucrari: x.lucrari || null, valoare: x.valoare })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

const tabel = (s: Pick<Sit, 'src'>) => (s.src === 'mas' ? 'cvr_measurements' : 'cvr_sit_manual')

export async function semneazaSit(s: Sit): Promise<void> {
  const { error } = await supabase.from(tabel(s)).update({ stare: 'semnata' }).eq('id', s.id)
  if (error) throw error
}

/** Înapoi la ciornă (semnată din greșeală). */
export async function desemneazaSit(s: Sit): Promise<void> {
  const { error } = await supabase.from(tabel(s)).update({ stare: 'ciorna' }).eq('id', s.id)
  if (error) throw error
}

/** Factura situației: număr și dată. Fără număr = nefacturată. */
export async function setFactura(s: Sit, nr: string | null, data: string | null): Promise<void> {
  const { error } = await supabase.from(tabel(s)).update({ factura_nr: nr, factura_data: nr ? data : null }).eq('id', s.id)
  if (error) throw error
}

/** Doar ciornele se pot șterge. */
export async function stergeSit(s: Sit): Promise<void> {
  const { error } = await supabase.from(tabel(s)).delete().eq('id', s.id).eq('stare', 'ciorna')
  if (error) throw error
}

const alocare = (miscareId: string, s: Pick<Sit, 'id' | 'src'>, suma: number) => ({
  miscare_id: miscareId,
  measurement_id: s.src === 'mas' ? s.id : null,
  manual_id: s.src === 'man' ? s.id : null,
  suma,
})

/** Plată (sau încasare) ori deducere pe un partener; opțional așezată direct pe o situație. */
export async function addMiscare(
  m: Omit<Miscare, 'id'>,
  pe?: { sit: Pick<Sit, 'id' | 'src'>; suma: number }
): Promise<void> {
  const { data, error } = await supabase
    .from('cvr_sit_miscari')
    .insert({ party: m.party, partener: m.partener, kind: m.kind, data: m.data, document: m.document, suma: m.suma })
    .select('id')
    .single()
  if (error) throw error
  if (pe && pe.suma > 0) {
    const r = await supabase.from('cvr_sit_alocari').insert(alocare(data.id as string, pe.sit, pe.suma))
    if (r.error) throw r.error
  }
}

/** Șterge o plată sau o deducere scrisă greșit; pleacă și de pe situațiile pe care era așezată. */
export async function stergeMiscare(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_sit_miscari').delete().eq('id', id)
  if (error) throw error
}

/** Așază o parte dintr-o deducere pe o situație. */
export async function addAlocare(miscareId: string, s: Pick<Sit, 'id' | 'src'>, suma: number): Promise<void> {
  const { error } = await supabase.from('cvr_sit_alocari').insert(alocare(miscareId, s, suma))
  if (error) throw error
}

/** Ia înapoi o deducere aplicată pe o situație; deducerea rămâne „de dedus". */
export async function stergeAlocare(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_sit_alocari').delete().eq('id', id)
  if (error) throw error
}

export async function setGarantie(jobId: string, party: Side, pct: number): Promise<void> {
  const { error } = await supabase.from('cvr_sit_garantii').upsert({ job_id: jobId, party, pct }, { onConflict: 'job_id,party' })
  if (error) throw error
}

export { msg as mesaj }

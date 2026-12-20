// Citirea și scrierea trackerului „Fundații" (0044).
//  · cvr_trackers.config: tipurile, prețurile, harta (cantitățile se schimbă aici)
//  · cvr_tracker_cells: câte fundații au terminat o fază într-o zi (f|tip|fază)
//  · cvr_tracker_rows (grp 'adi'): lucrările adiționale, cu preț
//  · cvr_measurements: situațiile de lucrări (beneficiar) și de plată (subcontractor)
//  · cvr_sub_payments: plăți și rețineri către subcontractor
//  · cvr_tracker_map: starea și numele fundațiilor de pe hartă
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sursa } from '../lib/nivel'
import type { Cell } from '../domain/trackerV2'
import type { Adit, FConfig, Measurement, Payment, Side } from '../domain/fundatii'

export interface MapItem {
  item_id: string
  name: string | null
  done: string[]
}

/** Datele unui tracker cu bani (Fundații, Poziții): aceleași tabele, alt `config`. */
export interface FundatiiData<C = FConfig> {
  tracker: { id: string; project_id: string; job_id: string | null; name: string; config: C }
  cells: Cell[]
  mas: Measurement[]
  plati: Payment[]
  adit: Adit[]
  map: MapItem[]
}

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))
const MAS = 'id, party, nr, date_from, date_to, lines, adit, manual'
const PAY = 'id, kind, reason, pay_date, amount, note'

export const ADIT = 'id, label, um, cant, pu, section, plain'
type AditRow = { id: string; label: string; um: string; cant: number | null; pu: number | null; section: string | null; plain: boolean }
export const toAdit = (r: AditRow): Adit => ({
  id: r.id,
  label: r.label,
  um: r.um,
  cant: Number(r.cant ?? 0),
  pu: Number(r.pu ?? 0),
  section: r.section,
  plain: r.plain,
})

/** Doar lucrările adiționale plătite (fără rândurile simple), pentru bani. */
export const platite = (l: Adit[]) => l.filter((a) => !a.plain)

async function fetchAll<C>(id: string): Promise<FundatiiData<C>> {
  const [t, c, m, p, a, h] = await Promise.all([
    supabase.from(sursa('cvr_trackers')).select('id, project_id, job_id, name, config').eq('id', id).single(),
    supabase.from('cvr_tracker_cells').select('row_key, work_date, qty').eq('tracker_id', id).limit(50000),
    supabase.from('cvr_measurements').select(MAS).eq('tracker_id', id).order('nr'),
    supabase.from('cvr_sub_payments').select(PAY).eq('tracker_id', id).order('pay_date'),
    supabase.from(sursa('cvr_tracker_rows')).select(ADIT).eq('tracker_id', id).eq('grp', 'adi').order('sort_order'),
    supabase.from('cvr_tracker_map').select('item_id, name, done').eq('tracker_id', id),
  ])
  for (const r of [t, c, m, p, a, h]) if (r.error) throw r.error
  return {
    tracker: t.data as FundatiiData<C>['tracker'],
    cells: ((c.data ?? []) as Cell[]).map((z) => ({ ...z, qty: Number(z.qty) })),
    mas: (m.data ?? []) as Measurement[],
    plati: ((p.data ?? []) as Payment[]).map((z) => ({ ...z, amount: Number(z.amount) })),
    adit: (a.data ?? []).map(toAdit),
    map: (h.data ?? []) as MapItem[],
  }
}

export function useFundatii<C = FConfig>(id: string) {
  const [data, setData] = useState<FundatiiData<C> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setData(await fetchAll<C>(id))
      setError(null)
    } catch (e) {
      setError(msg(e))
    }
  }, [id])
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, reload, setData }
}

export async function saveConfig(trackerId: string, config: object): Promise<void> {
  const { error } = await supabase.from('cvr_trackers').update({ config }).eq('id', trackerId)
  if (error) throw error
}

export async function addMeasurement(
  trackerId: string,
  m: { party: Side; nr: number; date_from: string; date_to: string; lines: Record<string, number>; adit: Record<string, number>; manual: boolean }
): Promise<Measurement> {
  const { data, error } = await supabase
    .from('cvr_measurements')
    .insert({ tracker_id: trackerId, ...m })
    .select(MAS)
    .single()
  if (error) throw error
  return data as Measurement
}

export async function deleteMeasurement(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_measurements').delete().eq('id', id)
  if (error) throw error
}

export async function addPayment(
  trackerId: string,
  p: { kind: 'plata' | 'retinere'; reason: string | null; pay_date: string; amount: number; note: string | null }
): Promise<Payment> {
  const { data, error } = await supabase
    .from('cvr_sub_payments')
    .insert({ tracker_id: trackerId, ...p })
    .select(PAY)
    .single()
  if (error) throw error
  return { ...(data as Payment), amount: Number(data.amount) }
}

export async function deletePayment(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_sub_payments').delete().eq('id', id)
  if (error) throw error
}

export async function saveMapItem(trackerId: string, it: MapItem): Promise<void> {
  const { error } = await supabase
    .from('cvr_tracker_map')
    .upsert({ tracker_id: trackerId, ...it, updated_at: new Date().toISOString() }, { onConflict: 'tracker_id,item_id' })
  if (error) throw error
}

export async function addAdit(
  trackerId: string,
  r: { label: string; um: string; cant: number; pu: number; sort_order: number; section?: string | null; plain?: boolean }
): Promise<Adit> {
  const { data, error } = await supabase
    .from('cvr_tracker_rows')
    .insert({ tracker_id: trackerId, grp: 'adi', custom: true, ...r })
    .select(ADIT)
    .single()
  if (error) throw error
  return toAdit(data as AditRow)
}

/** Mută un rând adăugat de om în altă secțiune a grilei (null = „Lucrări adiționale"). */
export async function moveRow(id: string, section: string | null): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_rows').update({ section }).eq('id', id).eq('custom', true)
  if (error) throw error
}

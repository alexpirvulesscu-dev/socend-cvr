// Citirea și scrierea trackerului v2 (0043).
//  · cvr_tracker_cells: cât s-a executat pe un rând într-o zi (gol = „Executat anterior")
//  · cvr_tracker_rows: sudura pe echipe, lucrările adiționale și cele adăugate de om
//  · cvr_tracker_plan: oamenii, zilele și startul din graficul de execuție
// Secțiunile, căminele și comentariile rămân în tabelele lor din v1.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sursa } from '../lib/nivel'
import type { Segment, Stare } from '../domain/tracker'
import type { Cell, ExtraRow, PlanRow, PointV2 } from '../domain/trackerV2'
import type { SegNote, TrackerRow } from './tracker'

export interface TrackerV2Data {
  tracker: TrackerRow
  segments: Segment[]
  points: PointV2[]
  notes: SegNote[]
  cells: Cell[]
  extras: ExtraRow[]
  plan: PlanRow[]
}

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

async function fetchAll(id: string): Promise<TrackerV2Data> {
  const [t, s, p, n, c, x, pl] = await Promise.all([
    supabase.from(sursa('cvr_trackers')).select('id, project_id, job_id, name, subtitle, config').eq('id', id).single(),
    supabase
      .from('cvr_tracker_segments')
      .select('code, from_pt, to_pt, part, parts, length_m, kind, note, sort_order')
      .eq('tracker_id', id)
      .order('sort_order'),
    supabase
      .from('cvr_tracker_points')
      .select('id, code, name, location, at_pt, status, note, sort_order, updated_at')
      .eq('tracker_id', id)
      .order('sort_order'),
    supabase.from('cvr_tracker_segment_notes').select('id, segment_code, body, created_at').eq('tracker_id', id).limit(10000),
    supabase.from('cvr_tracker_cells').select('row_key, work_date, qty').eq('tracker_id', id).limit(50000),
    supabase.from(sursa('cvr_tracker_rows')).select('id, grp, label, um, cant, custom, sort_order, section').eq('tracker_id', id).order('sort_order'),
    supabase.from('cvr_tracker_plan').select('row_key, people, days, start_date, after_key').eq('tracker_id', id),
  ])
  for (const r of [t, s, p, n, c, x, pl]) if (r.error) throw r.error
  return {
    tracker: t.data as TrackerRow,
    segments: ((s.data ?? []) as Segment[]).map((z) => ({ ...z, length_m: Number(z.length_m) })),
    points: (p.data ?? []) as PointV2[],
    notes: (n.data ?? []) as SegNote[],
    cells: ((c.data ?? []) as Cell[]).map((z) => ({ ...z, qty: Number(z.qty) })),
    extras: ((x.data ?? []) as ExtraRow[]).map((z) => ({ ...z, cant: z.cant === null ? null : Number(z.cant) })),
    plan: (pl.data ?? []) as PlanRow[],
  }
}

export function useTrackerV2(id: string) {
  const [data, setData] = useState<TrackerV2Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setData(await fetchAll(id))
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

/** O celulă: 0 o șterge, altfel o scrie (o singură valoare pe rând și zi). */
export async function saveCell(trackerId: string, rowKey: string, date: string | null, qty: number): Promise<void> {
  let del = supabase.from('cvr_tracker_cells').delete().eq('tracker_id', trackerId).eq('row_key', rowKey)
  del = date ? del.eq('work_date', date) : del.is('work_date', null)
  if (!qty) {
    const { error } = await del
    if (error) throw error
    return
  }
  // upsert pe (tracker, rând, zi); „Executat anterior" are ziua goală, deci întâi ștergem
  if (!date) {
    const { error: e1 } = await del
    if (e1) throw e1
    const { error } = await supabase.from('cvr_tracker_cells').insert({ tracker_id: trackerId, row_key: rowKey, work_date: null, qty })
    if (error) throw error
    return
  }
  const { error } = await supabase
    .from('cvr_tracker_cells')
    .upsert(
      { tracker_id: trackerId, row_key: rowKey, work_date: date, qty, updated_at: new Date().toISOString() },
      { onConflict: 'tracker_id,row_key,work_date' }
    )
  if (error) throw error
}

/** Golește tot rândul (inclusiv „Executat anterior"). */
/** Lungimea unei secțiuni, în m (0050: poate fi goală până se măsoară). */
export async function saveSegLength(trackerId: string, code: string, length: number): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_segments').update({ length_m: length }).eq('tracker_id', trackerId).eq('code', code)
  if (error) throw error
}

export async function clearRow(trackerId: string, rowKey: string): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_cells').delete().eq('tracker_id', trackerId).eq('row_key', rowKey)
  if (error) throw error
}

export async function addExtraRow(
  trackerId: string,
  r: { grp: 'sud' | 'adi'; label: string; um: string; cant: number | null; sort_order: number; section?: string | null }
): Promise<ExtraRow> {
  const { data, error } = await supabase
    .from('cvr_tracker_rows')
    .insert({ tracker_id: trackerId, ...r, custom: true })
    .select('id, grp, label, um, cant, custom, sort_order, section')
    .single()
  if (error) throw error
  return { ...(data as ExtraRow), cant: data.cant === null ? null : Number(data.cant) }
}

/** Șterge o lucrare adăugată de om, cu celulele ei. */
export async function deleteExtraRow(trackerId: string, id: string): Promise<void> {
  await clearRow(trackerId, `x|${id}`)
  const { error } = await supabase.from('cvr_tracker_rows').delete().eq('id', id).eq('custom', true)
  if (error) throw error
}

export async function savePlan(trackerId: string, p: PlanRow): Promise<void> {
  const { error } = await supabase
    .from('cvr_tracker_plan')
    .upsert({ tracker_id: trackerId, ...p, updated_at: new Date().toISOString() }, { onConflict: 'tracker_id,row_key' })
  if (error) throw error
}

export async function savePointStatus(id: string, status: Stare): Promise<PointV2> {
  const { data, error } = await supabase
    .from('cvr_tracker_points')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, code, name, location, at_pt, status, note, sort_order, updated_at')
    .single()
  if (error) throw error
  return data as PointV2
}

export async function savePointNote(id: string, note: string | null): Promise<PointV2> {
  const { data, error } = await supabase
    .from('cvr_tracker_points')
    .update({ note, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, code, name, location, at_pt, status, note, sort_order, updated_at')
    .single()
  if (error) throw error
  return data as PointV2
}

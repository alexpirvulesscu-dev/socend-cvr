// Citirea și scrierea trackerului „Zone" (0046).
//  · cvr_trackers.config: zonele, începutul, desenul hărții
//  · cvr_tracker_points: lucrările (code, name, location = zona, status, extra)
//  · cvr_tracker_cells: z|cod = ziua în care s-a terminat (1); m|M3 = lungimea tronsonului
//  · cvr_tracker_segment_notes: nota fiecărei zone (segment_code = zona)
//  · cvr_tracker_rows (grp 'adi'): lucrările adiționale, ca la Fundații
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Cell } from '../domain/trackerV2'
import type { Adit } from '../domain/situatii'
import type { ZConfig, ZItem } from '../domain/zone'

export interface ZNote {
  id: string
  segment_code: string
  body: string
  note_date: string
}

export interface ZoneData {
  tracker: { id: string; project_id: string; job_id: string | null; name: string; config: ZConfig }
  items: ZItem[]
  cells: Cell[]
  notes: ZNote[]
  adit: Adit[]
}

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))
const ITEM = 'id, code, name, location, status, extra, sort_order'
const NOTE = 'id, segment_code, body, note_date'

type ItemRow = { id: string; code: string; name: string; location: string | null; status: ZItem['status']; extra: boolean; sort_order: number }
const toItem = (r: ItemRow): ZItem => ({
  id: r.id,
  code: r.code,
  name: r.name,
  area: r.location ?? '',
  status: r.status,
  extra: r.extra,
  sort_order: r.sort_order,
})

async function fetchAll(id: string): Promise<ZoneData> {
  const [t, p, c, n, a] = await Promise.all([
    supabase.from('cvr_trackers').select('id, project_id, job_id, name, config').eq('id', id).single(),
    supabase.from('cvr_tracker_points').select(ITEM).eq('tracker_id', id).order('sort_order'),
    supabase.from('cvr_tracker_cells').select('row_key, work_date, qty').eq('tracker_id', id).limit(50000),
    supabase.from('cvr_tracker_segment_notes').select(NOTE).eq('tracker_id', id).order('note_date'),
    supabase.from('cvr_tracker_rows').select('id, label, um, cant, pu').eq('tracker_id', id).eq('grp', 'adi').order('sort_order'),
  ])
  for (const r of [t, p, c, n, a]) if (r.error) throw r.error
  return {
    tracker: t.data as ZoneData['tracker'],
    items: ((p.data ?? []) as ItemRow[]).map(toItem),
    cells: ((c.data ?? []) as Cell[]).map((z) => ({ ...z, qty: Number(z.qty) })),
    notes: (n.data ?? []) as ZNote[],
    adit: (a.data ?? []).map((r) => ({ id: r.id, label: r.label, um: r.um, cant: Number(r.cant ?? 0), pu: Number(r.pu ?? 0) })),
  }
}

export function useZone(id: string) {
  const [data, setData] = useState<ZoneData | null>(null)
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

/** Starea unei lucrări: ns / ip / done. */
export async function saveItem(id: string, patch: Partial<Pick<ZItem, 'status' | 'extra' | 'name'>>): Promise<void> {
  const { error } = await supabase
    .from('cvr_tracker_points')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function addItem(trackerId: string, it: { code: string; name: string; area: string; sort_order: number }): Promise<ZItem> {
  const { data, error } = await supabase
    .from('cvr_tracker_points')
    .insert({ tracker_id: trackerId, code: it.code, name: it.name, location: it.area, status: 'ns', sort_order: it.sort_order })
    .select(ITEM)
    .single()
  if (error) throw error
  return toItem(data as ItemRow)
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_points').delete().eq('id', id)
  if (error) throw error
}

export async function addNote(trackerId: string, area: string, body: string): Promise<ZNote> {
  const { data, error } = await supabase
    .from('cvr_tracker_segment_notes')
    .insert({ tracker_id: trackerId, segment_code: area, body })
    .select(NOTE)
    .single()
  if (error) throw error
  return data as ZNote
}

export async function updateNote(id: string, body: string): Promise<ZNote> {
  const { data, error } = await supabase
    .from('cvr_tracker_segment_notes')
    .update({ body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(NOTE)
    .single()
  if (error) throw error
  return data as ZNote
}

export async function deleteNote(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_segment_notes').delete().eq('id', id)
  if (error) throw error
}

// Citirea și scrierea trackerului pe hartă (0035):
//  · lucrările zonelor (cvr_tracker_items)
//  · valori pe cheie (cvr_tracker_kv): cota unui tronson („meas"), resursele externe ale unei zone („ext")
//  · comentariile zonelor stau în cvr_tracker_segment_notes, ca la trackerul pe traseu
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { HartaItem, HartaScene } from '../domain/harta'
import type { Stare } from '../domain/tracker'
import type { SegNote } from './tracker'

export interface HartaTracker {
  id: string
  name: string
  subtitle: string | null
  config: { scene: HartaScene }
}

export interface KvRow {
  kind: string
  key: string
  num: number | null
  txt: string | null
}

export interface HartaData {
  tracker: HartaTracker
  items: HartaItem[]
  kv: KvRow[]
  notes: SegNote[]
}

const ITEM_COLS = 'id, area, code, label, sort_order, status, done_on, extra'

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

async function fetchHarta(id: string): Promise<HartaData> {
  const [t, i, k, n] = await Promise.all([
    supabase.from('cvr_trackers').select('id, name, subtitle, config').eq('id', id).single(),
    supabase.from('cvr_tracker_items').select(ITEM_COLS).eq('tracker_id', id).limit(10000),
    supabase.from('cvr_tracker_kv').select('kind, key, num, txt').eq('tracker_id', id).limit(10000),
    supabase.from('cvr_tracker_segment_notes').select('id, segment_code, body, created_at').eq('tracker_id', id).limit(10000),
  ])
  for (const r of [t, i, k, n]) if (r.error) throw r.error
  return {
    tracker: t.data as HartaTracker,
    items: (i.data ?? []) as HartaItem[],
    kv: ((k.data ?? []) as KvRow[]).map((x) => ({ ...x, num: x.num == null ? null : Number(x.num) })),
    notes: (n.data ?? []) as SegNote[],
  }
}

export function useHarta(id: string) {
  const [data, setData] = useState<HartaData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setData(await fetchHarta(id))
      setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
  }, [id])
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, reload, setData }
}

export async function updateItem(
  id: string,
  patch: Partial<Pick<HartaItem, 'label' | 'sort_order' | 'status' | 'done_on' | 'extra'>>
): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function addItem(trackerId: string, it: { area: string; label: string; sort_order: number }): Promise<HartaItem> {
  const code = `${it.area}-x${Date.now().toString(36)}`
  const { data, error } = await supabase
    .from('cvr_tracker_items')
    .insert({ ...it, code, tracker_id: trackerId })
    .select(ITEM_COLS)
    .single()
  if (error) throw error
  return data as HartaItem
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_items').delete().eq('id', id)
  if (error) throw error
}

/** Scrie o valoare pe cheie; fără valoare, rândul se șterge. */
export async function setKv(trackerId: string, kind: string, key: string, v: { num?: number | null; txt?: string | null }): Promise<void> {
  const empty = (v.num == null || Number.isNaN(v.num)) && !v.txt
  const q = empty
    ? supabase.from('cvr_tracker_kv').delete().eq('tracker_id', trackerId).eq('kind', kind).eq('key', key)
    : supabase
        .from('cvr_tracker_kv')
        .upsert({ tracker_id: trackerId, kind, key, num: v.num ?? null, txt: v.txt ?? null }, { onConflict: 'tracker_id,kind,key' })
  const { error } = await q
  if (error) throw error
}

export function statusPatch(status: Stare, today: string): { status: Stare; done_on: string | null } {
  return { status, done_on: status === 'done' ? today : null }
}

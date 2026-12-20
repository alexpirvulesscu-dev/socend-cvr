// Trackerele de execuție: lista scurtă (pentru fila „Tracker" a proiectului) și
// comentariile secțiunilor. Restul datelor trackerului v2 stă în trackerV2.ts.
// Tabelele vechi (bife, jurnal zilnic, puncte de control) rămân în bază, necitite.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sursa } from '../lib/nivel'
import type { TrackerConfig } from '../domain/tracker'

export interface TrackerRow {
  id: string
  project_id: string
  job_id: string | null
  name: string
  subtitle: string | null
  config: TrackerConfig
}

/** Un comentariu pe o secțiune a traseului; data și ora se pun singure. */
export interface SegNote {
  id: string
  segment_code: string
  body: string
  created_at: string
}

/** Lista scurtă a trackerelor (fără date), ca pagina proiectului să știe dacă are filă. */
export function useTrackerList() {
  const [list, setList] = useState<{ id: string; project_id: string; job_id: string | null; kind: string }[]>([])
  useEffect(() => {
    let live = true
    void supabase
      .from(sursa('cvr_trackers'))
      .select('id, project_id, job_id, kind')
      .then(({ data }) => {
        if (live && data) setList(data)
      })
    return () => {
      live = false
    }
  }, [])
  return list
}

const NOTE_COLS = 'id, segment_code, body, created_at'

export async function addSegNote(trackerId: string, n: { segment_code: string; body: string }): Promise<SegNote> {
  const { data, error } = await supabase
    .from('cvr_tracker_segment_notes')
    .insert({ ...n, tracker_id: trackerId })
    .select(NOTE_COLS)
    .single()
  if (error) throw error
  return data as SegNote
}

export async function updateSegNote(id: string, body: string): Promise<SegNote> {
  const { data, error } = await supabase
    .from('cvr_tracker_segment_notes')
    .update({ body })
    .eq('id', id)
    .select(NOTE_COLS)
    .single()
  if (error) throw error
  return data as SegNote
}

export async function deleteSegNote(id: string): Promise<void> {
  const { error } = await supabase.from('cvr_tracker_segment_notes').delete().eq('id', id)
  if (error) throw error
}

/** Ziua de azi în România, „yyyy-mm-dd". */
export function azi(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' })
}

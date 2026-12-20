// Citirea trackerului „Galerie" (0051). Scrierile folosesc funcțiile existente:
//  · cvr_trackers.config: capitolele, lucrările și cantitățile din ofertă (saveConfig)
//  · cvr_tracker_cells: l|lucrare și x|rând pe zile; m|odihnă|cheie și g|odihnă|cheie pentru hartă (saveCell)
//  · cvr_tracker_rows (grp 'adi'): rândurile adăugate de om, fără preț
//  · cvr_tracker_segment_notes: comentariile fiecărei secțiuni (segment_code = o0, o1, ...)
//  · cvr_measurements, cvr_sub_payments: situațiile și plățile, ca la Fundații (addMeasurement, addPayment)
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sursa } from '../lib/nivel'
import type { Cell } from '../domain/trackerV2'
import type { Adit, Measurement, Payment } from '../domain/situatii'
import type { GConfig } from '../domain/galerie'
import { ADIT, toAdit } from './fundatii'
import type { ZNote } from './zone'

export interface GalerieData {
  tracker: { id: string; project_id: string; job_id: string | null; name: string; config: GConfig }
  cells: Cell[]
  adit: Adit[]
  notes: ZNote[]
  mas: Measurement[]
  plati: Payment[]
}

const msg = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e)))

async function fetchAll(id: string): Promise<GalerieData> {
  const [t, c, a, n, m, p] = await Promise.all([
    supabase.from(sursa('cvr_trackers')).select('id, project_id, job_id, name, config').eq('id', id).single(),
    supabase.from('cvr_tracker_cells').select('row_key, work_date, qty').eq('tracker_id', id).limit(50000),
    supabase.from(sursa('cvr_tracker_rows')).select(ADIT).eq('tracker_id', id).eq('grp', 'adi').order('sort_order'),
    supabase.from('cvr_tracker_segment_notes').select('id, segment_code, body, note_date').eq('tracker_id', id).order('note_date'),
    supabase.from('cvr_measurements').select('id, party, nr, date_from, date_to, lines, adit, manual').eq('tracker_id', id).order('nr'),
    supabase.from('cvr_sub_payments').select('id, kind, reason, pay_date, amount, note').eq('tracker_id', id).order('pay_date'),
  ])
  for (const r of [t, c, a, n, m, p]) if (r.error) throw r.error
  return {
    tracker: t.data as GalerieData['tracker'],
    cells: ((c.data ?? []) as Cell[]).map((z) => ({ ...z, qty: Number(z.qty) })),
    adit: (a.data ?? []).map(toAdit),
    notes: (n.data ?? []) as ZNote[],
    mas: (m.data ?? []) as Measurement[],
    plati: ((p.data ?? []) as Payment[]).map((z) => ({ ...z, amount: Number(z.amount) })),
  }
}

export function useGalerie(id: string) {
  const [data, setData] = useState<GalerieData | null>(null)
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

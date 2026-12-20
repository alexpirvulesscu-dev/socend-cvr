// Trackerul v2 al unui job pe traseu (Peștișani). File: Sumar, Tracker (grila
// pe zile), Hartă și Situații de lucrări (gri: acest job nu le face aici). Datele: 0043.
import { useState } from 'react'
import { ErrorStrip, NeutralPill, SegmentedControl, Skeleton } from '../../../components/ui'
import { FileRow, file, remTab, type JobExtras } from '../comun/JobFile'
import { useLabourHours } from '../../../data/labour'
import { useTrackerV2, type TrackerV2Data } from '../../../data/trackerV2'
import { num } from '../../../lib/format'
import { dt } from './bits'
import { Grila } from './Grila'
import { Harta } from './Harta'
import { useT2 } from './state'
import { Sumar } from './Sumar'

type Fila = 'sumar' | 'tracker' | 'harta' | 'situatii' | 'remedieri'

export function TrackerV2({ trackerId, x, sub }: { trackerId: string; x: JobExtras; sub?: string | null }) {
  const { data, error, reload, setData } = useTrackerV2(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} x={x} sub={sub ?? null} />
}

function Ecran({ data, setData, x, sub }: { data: TrackerV2Data; setData: (d: TrackerV2Data) => void; x: JobExtras; sub: string | null }) {
  const t = useT2(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const { hours } = useLabourHours()
  const jobId = data.tracker.job_id
  const ore = jobId && hours.byJob[jobId] !== undefined ? hours.byJob[jobId] : null
  const traseu = data.segments.reduce((s, x) => s + Number(x.length_m), 0)
  const nem = data.segments.filter((s) => !(Number(s.length_m) > 0)).length

  return (
    <div>
      <div className="mb-4 space-y-3">
        <div>
          {data.tracker.subtitle && <p className="text-sub font-semibold text-ink-3">{data.tracker.subtitle}</p>}
          <h2 className="text-card font-semibold text-ink-1">{data.tracker.name}</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <NeutralPill>{data.segments.length} secțiuni</NeutralPill>
          <NeutralPill>{t.model.tasks.length} lucrări</NeutralPill>
          <NeutralPill>Traseu {num(traseu, 1)} m</NeutralPill>
          {nem > 0 && (
            <NeutralPill>
              Măsurate {data.segments.length - nem} / {data.segments.length}
            </NeutralPill>
          )}
          <NeutralPill>Început {dt(t.start)}</NeutralPill>
          {sub && <NeutralPill>Subcontractor {sub}</NeutralPill>}
        </div>
        <FileRow x={x}>
          <SegmentedControl
            value={fila}
            onChange={setFila}
            options={file<Fila>(x, [
              { value: 'sumar', label: 'Sumar' },
              { value: 'tracker', label: 'Tracker' },
              { value: 'harta', label: 'Hartă' },
              { value: 'situatii', label: 'Situații de lucrări', disabled: true },
              remTab(x),
            ])}
          />
        </FileRow>
      </div>

      {fila === 'remedieri' && x.remedieri}
      {fila === 'sumar' && (
        <div className="space-y-4">
          <Sumar t={t} hours={ore} />
          {x.oferte?.()}
        </div>
      )}
      {fila === 'tracker' && <Grila t={t} />}
      {fila === 'harta' && <Harta t={t} />}
    </div>
  )
}

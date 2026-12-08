// Trackerul v2 al unui job (primul: Peștișani). Patru file: Sumar, Tracker
// (grila pe zile), Hartă și Grafic de execuție. Datele: 0043.
import { useState } from 'react'
import { ErrorStrip, NeutralPill, SegmentedControl, Skeleton } from '../../../components/ui'
import { useLabourHours } from '../../../data/labour'
import { useTrackerV2, type TrackerV2Data } from '../../../data/trackerV2'
import { num } from '../../../lib/format'
import { dt } from './bits'
import { Grafic } from './Grafic'
import { Grila } from './Grila'
import { Harta } from './Harta'
import { useT2 } from './state'
import { Sumar } from './Sumar'

type Fila = 'sumar' | 'tracker' | 'harta' | 'grafic'

export function TrackerV2({ trackerId }: { trackerId: string }) {
  const { data, error, reload, setData } = useTrackerV2(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} />
}

function Ecran({ data, setData }: { data: TrackerV2Data; setData: (d: TrackerV2Data) => void }) {
  const t = useT2(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const { hours } = useLabourHours()
  const jobId = data.tracker.job_id
  const ore = jobId && hours.byJob[jobId] !== undefined ? hours.byJob[jobId] : null
  const traseu = data.segments.reduce((s, x) => s + Number(x.length_m), 0)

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
          <NeutralPill>Început {dt(t.start)}</NeutralPill>
          {t.end && <NeutralPill>Final estimat {dt(t.end)}</NeutralPill>}
        </div>
        <SegmentedControl
          value={fila}
          onChange={setFila}
          options={[
            { value: 'sumar', label: 'Sumar' },
            { value: 'tracker', label: 'Tracker' },
            { value: 'harta', label: 'Hartă' },
            { value: 'grafic', label: 'Grafic de execuție' },
          ]}
        />
      </div>

      {fila === 'sumar' && <Sumar t={t} hours={ore} />}
      {fila === 'tracker' && <Grila t={t} />}
      {fila === 'harta' && <Harta t={t} />}
      {fila === 'grafic' && <Grafic t={t} />}
    </div>
  )
}

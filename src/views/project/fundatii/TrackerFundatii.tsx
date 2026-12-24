// Trackerul „Fundații" (Tracker Tip 3, primul: BESS Potlogi). File: Sumar,
// Tracker (grila pe zile), Hartă și Situații de lucrări. Datele: 0044.
import { useState } from 'react'
import { ErrorStrip, NeutralPill, SegmentedControl, Skeleton } from '../../../components/ui'
import { FileRow, file, remTab, type JobExtras } from '../comun/JobFile'
import { useFundatii, type FundatiiData } from '../../../data/fundatii'
import { sitOf, totalBuc } from '../../../domain/fundatii'
import { dt } from '../tracker/bits'
import type { OreJob } from '../../../domain/labour'
import { FGrila } from './Grila'
import { FHarta } from './Harta'
import { Situatii } from '../comun/Situatii'
import { FSumar } from './Sumar'
import { useTF } from './state'

type Fila = 'sumar' | 'tracker' | 'harta' | 'situatii' | 'remedieri'

export function TrackerFundatii({ trackerId, hours, x }: { trackerId: string; hours: OreJob | null; x: JobExtras }) {
  const { data, error, reload, setData } = useFundatii(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} hours={hours} x={x} />
}

function Ecran({
  data,
  setData,
  hours,
  x,
}: {
  data: FundatiiData
  setData: (d: FundatiiData) => void
  hours: OreJob | null
  x: JobExtras
}) {
  const t = useTF(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const cfg = data.tracker.config

  return (
    <div>
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <NeutralPill>Beneficiar {cfg.client}</NeutralPill>
          <NeutralPill>Subcontractor {cfg.sub}</NeutralPill>
          <NeutralPill>
            {totalBuc(cfg)} fundații, {cfg.tipuri.length} tipuri
          </NeutralPill>
          <NeutralPill>Început {dt(cfg.start)}</NeutralPill>
        </div>
        <FileRow x={x}>
          <SegmentedControl
            value={fila}
            onChange={setFila}
            options={file<Fila>(x, [
              { value: 'sumar', label: 'Sumar' },
              { value: 'tracker', label: 'Tracker' },
              { value: 'harta', label: 'Hartă' },
              { value: 'situatii', label: 'Situații de lucrări', disabled: !cfg.situatii },
              remTab(x),
            ])}
          />
        </FileRow>
      </div>

      {fila === 'remedieri' && x.remedieri}
      {fila === 'sumar' && (
        <div className="space-y-4">
          <FSumar t={t} hours={hours} />
          {x.oferte?.(cfg.oferte)}
        </div>
      )}
      {fila === 'tracker' && <FGrila t={t} />}
      {fila === 'harta' && <FHarta t={t} />}
      {fila === 'situatii' && (
        <Situatii
          s={sitOf(t.m)}
          trackerId={data.tracker.id}
          today={t.today}
          setMas={(mas) => setData({ ...data, mas })}
          spre={x.spreSituatii}
        />
      )}
    </div>
  )
}

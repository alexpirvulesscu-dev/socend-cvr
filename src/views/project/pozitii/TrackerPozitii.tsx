// Trackerul „Poziții din ofertă" (primul: R09-R18 BESS Potlogi). File: Sumar,
// Tracker (grila pe zile, pe pozițiile ofertei), Hartă (gri: jobul nu are) și
// Situații de lucrări. Datele: aceleași tabele ca Fundații (0044, 0046).
import { useState } from 'react'
import { Card, ErrorStrip, NeutralPill, SegmentedControl, Skeleton } from '../../../components/ui'
import { FileRow, file, remTab, type JobExtras } from '../comun/JobFile'
import { useFundatii } from '../../../data/fundatii'
import {
  antCap,
  capTitlu,
  done,
  isHKey,
  lKey,
  linii,
  progCap,
  progLin,
  progres,
  rowDone,
  sitOf,
  terminate,
  type PConfig,
} from '../../../domain/pozitii'
import { bani } from '../../../domain/situatii'
import { DASH, num, pct } from '../../../lib/format'
import { BaniCards, MarjaTile } from '../comun/Bani'
import { Grila } from '../comun/Grila'
import { Situatii } from '../comun/Situatii'
import { DonutPct, PctPill, Tile, dt, nr } from '../tracker/bits'
import { PHarta } from './Harta'
import { useTP, type PData, type TP } from './state'
import { useComplet } from '../../../lib/nivel'

type Fila = 'sumar' | 'tracker' | 'harta' | 'situatii' | 'remedieri'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function TrackerPozitii({ trackerId, hours, x }: { trackerId: string; hours: number | null; x: JobExtras }) {
  const { data, error, reload, setData } = useFundatii<PConfig>(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} hours={hours} x={x} />
}

function Ecran({ data, setData, hours, x }: { data: PData; setData: (d: PData) => void; x: JobExtras; hours: number | null }) {
  const t = useTP(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const cfg = data.tracker.config

  return (
    <div>
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <NeutralPill>Beneficiar {cfg.client}</NeutralPill>
          {cfg.sub && <NeutralPill>Subcontractor {cfg.sub}</NeutralPill>}
          <NeutralPill>
            {linii(cfg).length} poziții, {cfg.capitole.length} capitole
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
              { value: 'harta', label: 'Hartă', disabled: !cfg.harta },
              { value: 'situatii', label: 'Situații de lucrări', disabled: !cfg.situatii },
              remTab(x),
            ])}
          />
        </FileRow>
      </div>

      {fila === 'remedieri' && x.remedieri}
      {fila === 'sumar' && (
        <div className="space-y-4">
          <Sumar t={t} hours={hours} />
          {x.oferte?.(cfg.oferte)}
        </div>
      )}
      {fila === 'tracker' && <PGrila t={t} />}
      {fila === 'harta' && cfg.harta && <PHarta t={t} />}
      {fila === 'situatii' && (
        <Situatii
          s={sitOf(t.m)}
          trackerId={data.tracker.id}
          today={t.today}
          setMas={(mas) => setData({ ...data, mas })}
          setPlati={(plati) => setData({ ...data, plati })}
        />
      )}
    </div>
  )
}

function Sumar({ t, hours }: { t: TP; hours: number | null }) {
  const { m } = t
  const cfg = m.cfg
  const c = bani(sitOf(m))
  const p = progres(m)
  const n = terminate(m)
  const nt = linii(cfg).length
  const complet = useComplet()
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Progres" value={pct(p)} bar={p} sub={`media celor ${nt} poziții`} />
        <Tile label="Poziții terminate" value={`${n} / ${nt}`} bar={nt ? n / nt : 0} />
        {complet && <Tile label="Ore lucrate" value={hours === null ? DASH : `${num(hours)} h`} />}
        {!complet ? null : cfg.sub ? (
          <MarjaTile c={c} client={cfg.client} />
        ) : (
          <Tile
            label="Măsurat în situații"
            value={`${num(c.client.masurat)} lei`}
            bar={c.client.contract ? c.client.masurat / c.client.contract : 0}
            sub={`din ${num(c.client.contract)} lei`}
          />
        )}
      </div>

      <BaniCards c={c} client={cfg.client} sub={cfg.sub} />

      <Card title="Progres pe capitole">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Capitol</th>
                {cfg.feluri.map(([, nume]) => (
                  <th key={nume} className={`${th} !text-center`}>
                    {nume}
                  </th>
                ))}
                {!cfg.feluri.length && <th className={`${th} !text-right`}>Terminate</th>}
                <th className={`${th} !text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {cfg.capitole.map((k) => (
                <tr key={k.id}>
                  <td className={td}>
                    <span className="font-semibold text-ink-1">{k.nume}</span>
                    {k.plan && <span className="block text-sub text-ink-3">{k.plan}</span>}
                  </td>
                  {cfg.feluri.map(([fel]) => {
                    const l = k.linii.find((x) => x.fel === fel)
                    return (
                      <td key={fel} className={`${td} text-center`}>
                        {l ? (
                          <span title={`${nr(done(m, l.id))} din ${nr(l.cant)} ${l.um}`}>
                            <PctPill p={progLin(m, l.id)} />
                          </span>
                        ) : (
                          <span className="text-ink-4">{DASH}</span>
                        )}
                      </td>
                    )
                  })}
                  {!cfg.feluri.length && (
                    <td className={`${td} text-right tabular-nums text-ink-2`}>
                      {k.linii.filter((l) => progLin(m, l.id) >= 1).length} / {k.linii.length}
                    </td>
                  )}
                  <td className={`${td} text-right`}>
                    <DonutPct p={progCap(m, k)} title={`${k.nume}: ${pct(progCap(m, k))}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

    </div>
  )
}

function PGrila({ t }: { t: TP }) {
  const { m, data } = t
  const cfg = m.cfg
  const complet = useComplet()
  return (
    <Grila
      g={{
        start: cfg.start,
        today: t.today,
        cells: data.cells.filter((c) => !isHKey(c.row_key)),
        v: m.v,
        hint: 'Scrie un număr, de exemplu 2,5.',
        groups: cfg.capitole.map((k) => ({
          id: k.id,
          label: capTitlu(k),
          title: capTitlu(k),
          pct: progCap(m, k),
          ant: antCap(m, k),
          rows: k.linii.map((l) => ({
            key: lKey(l.id),
            label: l.scurt,
            det: !complet
              ? l.pe
                ? `${nr(l.pe)} ${l.umOf} / buc`
                : undefined
              : l.pe
                ? `${nr(l.pe)} ${l.umOf} / buc · ${num(l.pu, 2)} lei / ${l.umOf}`
                : `${num(l.pu, 2)} lei / ${l.um}`,
            um: l.um,
            cant: l.cant,
            full: `${k.nume} · ${l.scurt}`,
            qty: { id: l.id, value: l.cant },
          })),
        })),
        progress: { n: terminate(m), nt: linii(cfg).length, unit: 'poziții terminate', p: progres(m) },
        rowDone: (key) => rowDone(m, key),
        setCell: t.setCell,
        setQty: t.setQty,
        adit: {
          trackerId: data.tracker.id,
          list: data.adit,
          set: (adit, cells) => t.setData({ ...data, adit, cells: cells ?? data.cells }),
        },
      }}
    />
  )
}

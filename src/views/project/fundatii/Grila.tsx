// Fila „Tracker" a trackerului de fundații: grila comună, cu tipurile de
// fundații ca grupuri (cantitatea se schimbă pe rândul tipului) și fazele sub ele.
import { Grila } from '../comun/Grila'
import {
  antTip,
  fKey,
  fazaDet,
  fazaNume,
  fazaScurt,
  fazeT,
  lbl,
  pasi,
  pasiTotal,
  progTipAvg,
  r2,
  rowDone,
} from '../../../domain/fundatii'
import type { TF } from './state'

export function FGrila({ t }: { t: TF }) {
  const { m, data } = t
  const cfg = m.cfg
  return (
    <Grila
      g={{
        start: cfg.start,
        today: t.today,
        cells: data.cells,
        v: m.v,
        groups: cfg.tipuri.map((x) => {
          const p = progTipAvg(m, x.id)
          return {
            id: x.id,
            label: lbl(x),
            title: `${lbl(x)} (${x.dims})`,
            um: 'buc',
            qty: { id: x.id, value: x.buc },
            exec: r2(x.buc * p),
            pct: p,
            ant: antTip(m, x.id),
            rows: fazeT(cfg, x.id).map((f) => ({
              key: fKey(x.id, f),
              label: fazaScurt(x, f),
              det: fazaDet(x, f),
              um: 'buc',
              cant: x.buc,
              full: `${lbl(x)} · ${fazaNume(x, f)}`,
            })),
          }
        }),
        progress: { n: pasi(m), nt: pasiTotal(m), unit: 'faze' },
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

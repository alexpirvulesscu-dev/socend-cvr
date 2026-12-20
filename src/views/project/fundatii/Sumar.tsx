// Fila „Sumar": patru cifre, banii cu beneficiarul și cu subcontractorul,
// progresul pe tipuri de fundații și documentele atașate.
import { Card } from '../../../components/ui'
import {
  areTalpa,
  cifreComune,
  done,
  fazeT,
  lbl,
  pasiTip,
  pasiTotalTip,
  progresTip,
} from '../../../domain/fundatii'
import { BaniCards, Documente, MarjaTile } from '../comun/Bani'
import { DASH, num, pct } from '../../../lib/format'
import { useComplet } from '../../../lib/nivel'
import { DonutPct, FracPill, Tile } from '../tracker/bits'
import type { TF } from './state'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function FSumar({ t, hours }: { t: TF; hours: number | null }) {
  const { m } = t
  const complet = useComplet()
  const cfg = m.cfg
  const c = cifreComune(m)
  const cuTalpa = cfg.tipuri.filter((x) => areTalpa(cfg, x.id))
  const talpi = cuTalpa.reduce((a, x) => a + done(m, x.id, 'talpa'), 0)
  const talpiTot = cuTalpa.reduce((a, x) => a + x.buc, 0)
  const sh = (x: number, of: number) => (of ? x / of : 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Progres" value={pct(c.progres)} bar={c.progres} sub={`${c.pasi} din ${c.pasiTotal} faze`} />
        <Tile
          label="Fundații complete"
          value={`${c.fundatiiComplete} / ${c.fundatiiTotal}`}
          bar={sh(c.fundatiiComplete, c.fundatiiTotal)}
          sub={`Tălpi turnate: ${talpi} / ${talpiTot}`}
        />
        {complet && <Tile label="Ore lucrate" value={hours === null ? DASH : `${num(hours)} h`} />}
        <MarjaTile c={c} client={cfg.client} />
      </div>

      <BaniCards c={c} client={cfg.client} sub={cfg.sub} />

      <Card title="Progres pe tipuri de fundații">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Tip</th>
                {['Armare', 'Cofrare', 'Piese', 'Talpă', 'Cuzineți'].map((h) => (
                  <th key={h} className={`${th} !text-center`}>
                    {h}
                  </th>
                ))}
                <th className={`${th} !text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {cfg.tipuri.map((x) => (
                <tr key={x.id}>
                  <td className={td}>
                    <span className="font-semibold text-ink-1">{x.eticheta ?? x.id}</span>
                    {!x.eticheta && <span className="text-ink-2 max-sm:hidden"> · {x.nume}</span>}
                    <span className="block text-sub text-ink-3">{x.buc} buc</span>
                  </td>
                  {cfg.faze.map((f) => (
                    <td key={f} className={`${td} text-center`}>
                      {fazeT(cfg, x.id).includes(f) ? <FracPill n={done(m, x.id, f)} t={x.buc} /> : <span className="text-ink-4">{DASH}</span>}
                    </td>
                  ))}
                  <td className={`${td} text-right`}>
                    <DonutPct
                      p={progresTip(m, x.id)}
                      title={`${lbl(x)}: ${pasiTip(m, x.id)} din ${pasiTotalTip(m, x.id)} faze terminate`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Documente oferte={cfg.oferte} />
    </div>
  )
}

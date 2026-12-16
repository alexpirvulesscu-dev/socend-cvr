// Fila „Sumar": patru cifre, banii cu beneficiarul și cu subcontractorul,
// progresul pe tipuri de fundații și documentele atașate.
import { Card, ProgressBar } from '../../../components/ui'
import {
  areTalpa,
  cifreComune,
  done,
  fazeT,
  lbl,
  pasiTip,
  pasiTotalTip,
  progresTip,
  r2,
} from '../../../domain/fundatii'
import { DASH, num, pct } from '../../../lib/format'
import { Donut, DonutPct, FracPill, Tile } from '../tracker/bits'
import type { TF } from './state'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'
export const lei2 = (n: number) => `${num(n, 2)} lei`

function Ledger({ rows }: { rows: { label: string; v: number; share?: number; total?: boolean }[] }) {
  return (
    <div className="divide-y divide-line-1">
      {rows.map((r) => (
        <div
          key={r.label}
          className={`grid grid-cols-[1fr_minmax(60px,140px)_auto] items-center gap-4 py-2.5 text-row ${r.total ? 'font-semibold text-ink-1' : 'text-ink-2'}`}
        >
          <span>{r.label}</span>
          {r.share !== undefined ? <ProgressBar donePct={Math.min(1, r.share)} tone="pos" /> : <span />}
          <span className="text-right tabular-nums">{lei2(r.v)}</span>
        </div>
      ))}
    </div>
  )
}

export function FSumar({ t, hours }: { t: TF; hours: number | null }) {
  const { m } = t
  const cfg = m.cfg
  const c = cifreComune(m)
  const cuTalpa = cfg.tipuri.filter((x) => areTalpa(cfg, x.id))
  const talpi = cuTalpa.reduce((a, x) => a + done(m, x.id, 'talpa'), 0)
  const talpiTot = cuTalpa.reduce((a, x) => a + x.buc, 0)
  const pm = c.client.contract ? c.marja / c.client.contract : 0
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
        <Tile label="Ore lucrate" value={hours === null ? DASH : `${num(hours)} h`} />
        <div className="flex flex-col gap-1 rounded-card border border-line-2 bg-paper-0 p-5 shadow-e1">
          <p className="text-sub font-medium text-ink-3">Marjă pe contract</p>
          <div className="flex items-center gap-4">
            <span className="relative inline-flex">
              <Donut p={pm} size={72} sw={10} title={`Marjă ${pct(pm)} din contractul cu ${cfg.client}`} />
              <span className="absolute inset-0 flex items-center justify-center text-sub font-semibold tabular-nums text-ink-1">
                {Math.round(pm * 100)}%
              </span>
            </span>
            <span className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">{num(c.marja)} lei</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={`Încasăm de la ${cfg.client}`}>
          <Ledger
            rows={[
              { label: 'Contract', v: c.client.contract },
              { label: 'Executat', v: c.client.executat, share: sh(c.client.executat, c.client.contract) },
              { label: 'Măsurat în situații', v: c.client.masurat, share: sh(c.client.masurat, c.client.contract) },
              { label: 'Rămas de măsurat', v: c.client.ramasDeMasurat, total: true },
            ]}
          />
        </Card>
        <Card title={`Plătim către ${cfg.sub}`}>
          <Ledger
            rows={[
              { label: 'Contract', v: c.sub.contract },
              { label: 'Executat', v: c.sub.executat, share: sh(c.sub.executat, c.sub.contract) },
              { label: 'Măsurat în situații', v: c.sub.masurat, share: sh(c.sub.masurat, c.sub.contract) },
              {
                label: 'Plătit + rețineri',
                v: r2(c.sub.platit + c.sub.retineri),
                share: sh(c.sub.platit + c.sub.retineri, c.sub.contract),
              },
              { label: 'Rest de plată acum', v: c.sub.restDePlata, total: true },
            ]}
          />
        </Card>
      </div>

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

      {cfg.oferte.length > 0 && (
        <Card title="Documente atașate">
          <div className="space-y-2.5">
            {cfg.oferte.map((o) => (
              <div key={o.fisier} className="flex items-center gap-3">
                <span className="rounded-[6px] bg-pos-bg px-1.5 py-1 text-meta font-bold text-pos-pill">XLSX</span>
                <div className="min-w-0 text-row">
                  <p className="truncate text-ink-1">
                    <b className="font-semibold">Ofertă</b> · {o.fisier}
                  </p>
                  <p className="text-sub text-ink-3">{o.ce}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

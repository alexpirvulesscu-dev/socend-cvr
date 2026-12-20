// Piese de „Sumar" comune trackerelor cu bani: marja pe contract, banii cu
// beneficiarul și cu subcontractorul, documentele atașate.
import { Card, ProgressBar } from '../../../components/ui'
import { r2, type bani } from '../../../domain/situatii'
import { num, pct } from '../../../lib/format'
import { Donut } from '../tracker/bits'
import { useComplet } from '../../../lib/nivel'

type Bani = ReturnType<typeof bani>

export const lei2 = (n: number) => `${num(n, 2)} lei`
const sh = (x: number, of: number) => (of ? x / of : 0)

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

export function MarjaTile({ c, client }: { c: Bani; client: string }) {
  const complet = useComplet()
  const pm = c.client.contract ? c.marja / c.client.contract : 0
  if (!complet) return null
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line-2 bg-paper-0 p-5 shadow-e1">
      <p className="text-sub font-medium text-ink-3">Marjă pe contract</p>
      <div className="flex items-center gap-4">
        <span className="relative inline-flex">
          <Donut p={pm} size={72} sw={10} title={`Marjă ${pct(pm)} din contractul cu ${client}`} />
          <span className="absolute inset-0 flex items-center justify-center text-sub font-semibold tabular-nums text-ink-1">
            {Math.round(pm * 100)}%
          </span>
        </span>
        <span className="text-stat-sm font-bold tracking-[-0.02em] tabular-nums text-ink-1">{num(c.marja)} lei</span>
      </div>
    </div>
  )
}

export function BaniCards({ c, client, sub }: { c: Bani; client: string; sub: string }) {
  const complet = useComplet()
  if (!complet) return null
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title={`Încasăm de la ${client}`}>
        <Ledger
          rows={[
            { label: 'Contract', v: c.client.contract },
            { label: 'Executat', v: c.client.executat, share: sh(c.client.executat, c.client.contract) },
            { label: 'Măsurat în situații', v: c.client.masurat, share: sh(c.client.masurat, c.client.contract) },
            { label: 'Rămas de măsurat', v: c.client.ramasDeMasurat, total: true },
          ]}
        />
      </Card>
      {sub && <Card title={`Plătim către ${sub}`}>
        <Ledger
          rows={[
            { label: 'Contract', v: c.sub.contract },
            { label: 'Executat', v: c.sub.executat, share: sh(c.sub.executat, c.sub.contract) },
            { label: 'Măsurat în situații', v: c.sub.masurat, share: sh(c.sub.masurat, c.sub.contract) },
            { label: 'Rămas de măsurat', v: r2(c.sub.contract - c.sub.masurat), total: true },
          ]}
        />
      </Card>}
    </div>
  )
}

export function Documente({ oferte }: { oferte: { fisier: string; ce: string; tip?: string; titlu?: string }[] }) {
  const complet = useComplet()
  if (!complet || !oferte.length) return null
  return (
    <Card title="Documente atașate">
      <div className="space-y-2.5">
        {oferte.map((o) => (
          <div key={o.fisier} className="flex items-center gap-3">
            <span className="rounded-[6px] bg-pos-bg px-1.5 py-1 text-meta font-bold text-pos-pill">{o.tip ?? 'XLSX'}</span>
            <div className="min-w-0 text-row">
              <p className="truncate text-ink-1">
                <b className="font-semibold">{o.titlu ?? 'Ofertă'}</b> · {o.fisier}
              </p>
              <p className="text-sub text-ink-3">{o.ce}</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

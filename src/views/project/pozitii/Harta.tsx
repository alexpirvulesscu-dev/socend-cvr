// Fila „Hartă" a trackerului „Poziții din ofertă" (CHE Vidraru: GF2, Priză,
// Drenaj). Schiță simplă, nu la scară. Starea unei zone se citește din tracker;
// pe bucăți (Priză) fazele se bifează aici și adaugă 1 în tracker, azi.
import { useState, type ReactNode } from 'react'
import { Card, Pill, type Tone } from '../../../components/ui'
import { toast } from '../../../components/Toast'
import { done, hBucati, hProg, hStare, linie, type HStare, type PZona } from '../../../domain/pozitii'
import { PctPill, nr } from '../tracker/bits'
import type { TP } from './state'

const ST: Record<HStare, [string, Tone]> = { gata: ['Gata', 'pos'], lucru: ['În lucru', 'warn'], nou: ['Neînceput', 'neutral'] }
const FILL: Record<HStare, string> = { gata: 'var(--color-pos-bg)', lucru: 'var(--color-warn-bg)', nou: 'var(--color-paper-0)' }
const LINE: Record<HStare, string> = { gata: 'var(--color-pos-fill)', lucru: 'var(--color-warn-fill)', nou: 'var(--color-ink-4)' }
const dot = (p: number) => (p >= 1 ? 'var(--color-pos-fill)' : p > 0 ? 'var(--color-warn-fill)' : 'var(--color-line-3)')

const FUNDAL: Record<string, { fill: string; stroke?: string; sw?: number; op?: number }> = {
  podea: { fill: 'var(--color-paper-1)' },
  zid: { fill: 'none', stroke: 'var(--color-ink-4)', sw: 6, op: 0.6 },
  fir: { fill: 'none', stroke: 'var(--color-line-2)', sw: 3 },
  bloc: { fill: 'var(--color-ink-4)', op: 0.35 },
  perete: { fill: 'var(--color-line-2)', stroke: 'var(--color-ink-4)', sw: 1 },
  gol: { fill: 'var(--color-paper-0)', stroke: 'var(--color-ink-4)', sw: 1 },
}

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function PHarta({ t }: { t: TP }) {
  const { m } = t
  const H = m.cfg.harta!
  const [selId, setSelId] = useState(H.zone[0]?.id ?? '')
  const sel = H.zone.find((z) => z.id === selId) ?? H.zone[0]
  if (!sel) return null

  function zona(z: PZona) {
    const st = hStare(m, z)
    const on = z.id === sel.id
    const n = z.lucrari.length
    const dots = (x0: number, y: number) =>
      z.lucrari.map((id, i) => (
        <circle key={id} cx={x0 + i * 14} cy={y} r={4.5} fill={dot(hProg(m, z, id))} stroke="var(--color-paper-0)" />
      ))
    const stroke = on ? 'var(--color-accent)' : LINE[st]
    const sw = on ? 3.5 : 1.5
    let body: ReactNode
    if (z.et) {
      const a = z.et.a ?? 'middle'
      const pt = z.pt ?? { x: z.et.x, y: z.et.y + 13 }
      const x0 = a === 'middle' ? pt.x - (n - 1) * 7 : a === 'end' ? pt.x - (n - 1) * 14 : pt.x
      const pr = z.principal ? linie(m.cfg, z.principal) : null
      const bc = hBucati(m, z)
      body = (
        <>
          {z.hit?.map((f, i) => <rect key={`h${i}`} x={f.x} y={f.y} width={f.w} height={f.h} fill="transparent" />)}
          {z.lead && <line x1={z.lead[0]} y1={z.lead[1]} x2={z.lead[2]} y2={z.lead[3]} stroke="var(--color-ink-4)" />}
          {z.forme?.map((f, i) => (
            <rect
              key={`f${i}`}
              x={f.x}
              y={f.y}
              width={f.w}
              height={f.h}
              rx={Math.min(4, f.w / 2, f.h / 2)}
              fill={z.teava ? (st === 'nou' ? 'var(--color-ink-4)' : LINE[st]) : FILL[st]}
              stroke={z.teava ? 'none' : stroke}
              strokeWidth={sw}
            />
          ))}
          {z.linii?.map((p, i) => (
            <line
              key={`l${i}`}
              x1={p[0]}
              y1={p[1]}
              x2={p[2]}
              y2={p[3]}
              strokeLinecap="round"
              strokeWidth={on ? 6 : 4}
              stroke={i < bc.gata ? 'var(--color-pos-fill)' : i < bc.incepute ? 'var(--color-warn-fill)' : 'var(--color-ink-4)'}
            />
          ))}
          <text x={z.et.x} y={z.et.y} textAnchor={a} fontSize={13} fontWeight={600} fill="var(--color-ink-1)">
            <tspan textDecoration={on ? 'underline' : undefined}>{z.scurt ?? z.nume}</tspan>
            {pr && (
              <tspan dx={8} fontWeight={500} fill="var(--color-ink-3)">
                {nr(done(m, pr.id))} / {nr(pr.cant)} {pr.um}
              </tspan>
            )}
          </text>
          {dots(x0, pt.y)}
        </>
      )
    } else {
      const fs = z.forme ?? [{ x: z.x!, y: z.y!, w: z.w!, h: z.h! }]
      body = fs.map((f, i) => {
        const cx = f.x + f.w / 2
        const cy = f.y + f.h / 2
        return (
          <g key={i}>
            <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={6} fill={FILL[st]} stroke={stroke} strokeWidth={sw} />
            <text x={cx} y={cy - 3} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--color-ink-1)">
              {f.nume ?? z.nume}
            </text>
            {dots(cx - (n - 1) * 7, cy + 13)}
          </g>
        )
      })
    }
    const et = `${z.nume}${z.grup ? `, ${z.grup}` : ''}: ${ST[st][0]}`
    return (
      <g
        key={z.id}
        role="button"
        tabIndex={0}
        aria-pressed={on}
        aria-label={et}
        onClick={() => setSelId(z.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setSelId(z.id)
          }
        }}
        className="cursor-pointer outline-none"
      >
        <title>{et}</title>
        {body}
      </g>
    )
  }

  const st = hStare(m, sel)
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-card border border-line-2 bg-paper-0 p-3 shadow-e1">
        <svg
          viewBox={`0 0 ${H.w} ${H.h}`}
          className="mx-auto block h-auto w-full min-w-[640px] max-w-[1000px]"
          role="group"
          aria-label="Harta lucrării"
        >
          {H.fundal?.map((f, i) => {
            const s = FUNDAL[f.c] ?? FUNDAL.bloc
            const p = { fill: s.fill, stroke: s.stroke, strokeWidth: s.sw, opacity: s.op }
            return f.d ? <path key={i} d={f.d} {...p} /> : <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} {...p} />
          })}
          {H.repere?.map((q) => (
            <g key={q.nume}>
              <rect
                x={q.x}
                y={q.y}
                width={q.w}
                height={q.h}
                rx={6}
                fill={q.contur ? 'none' : 'var(--color-paper-1)'}
                stroke="var(--color-line-3)"
                strokeWidth={1.5}
                strokeDasharray={q.contur ? '6 5' : undefined}
              />
              <text
                x={q.ex ?? q.x + q.w / 2}
                y={q.ey ?? q.y + q.h / 2 + 4}
                textAnchor={q.ex != null ? 'start' : 'middle'}
                fontSize={11.5}
                fill="var(--color-ink-3)"
              >
                {q.nume}
              </text>
            </g>
          ))}
          {H.grupuri?.map((g) => (
            <g key={g.nume}>
              <rect x={g.x} y={g.y} width={g.w} height={g.h} rx={14} fill="none" stroke="var(--color-warn-fill)" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="6 5" />
              <text x={g.x + g.w / 2} y={g.y + 24} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--color-ink-3)">
                {g.nume}
              </text>
            </g>
          ))}
          {H.zone.map(zona)}
        </svg>
      </div>

      <Card
        title={
          <span className="flex flex-wrap items-center gap-2">
            {sel.nume}
            {sel.grup && <span className="font-normal text-ink-3">· {sel.grup}</span>}
            <Pill tone={ST[st][1]}>{ST[st][0]}</Pill>
          </span>
        }
      >
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              {sel.buc ? (
                <tr>
                  <th className={th}>Denumire lucrare</th>
                  <th className={`${th} !text-right`}>Pe bucată</th>
                  <th className={th} />
                </tr>
              ) : (
                <tr>
                  <th className={th}>Denumire lucrare</th>
                  <th className={th}>UM</th>
                  <th className={`${th} !text-right`}>Cantitate</th>
                  <th className={`${th} !text-right`}>Executat</th>
                  <th className={`${th} !text-right`}>%</th>
                </tr>
              )}
            </thead>
            <tbody>
              {sel.lucrari.map((id) => {
                const l = linie(m.cfg, id)
                if (sel.buc) {
                  const on = hProg(m, sel, id) >= 1
                  return (
                    <tr key={id}>
                      <td className={td} title={l.den}>
                        {l.scurt}
                      </td>
                      <td className={`${td} text-right tabular-nums text-ink-2`}>
                        {nr(l.pe ?? 1)} {l.umOf ?? l.um}
                      </td>
                      <td className={`${td} w-[120px] text-right`}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={async () => {
                            const r = await t.setPiece(sel, id)
                            if (r) toast(r)
                          }}
                          className={`h-9 w-[100px] rounded-btn border px-3 text-row font-semibold transition-colors duration-[120ms] ease-std ${
                            on ? 'border-pos bg-pos-bg text-pos-pill' : 'border-line-2 bg-paper-0 text-ink-2 hover:bg-paper-1'
                          }`}
                        >
                          {on ? '✓ Gata' : 'Gata'}
                        </button>
                      </td>
                    </tr>
                  )
                }
                return (
                  <tr key={id}>
                    <td className={td} title={l.den}>
                      {l.scurt}
                    </td>
                    <td className={`${td} text-ink-3`}>{l.um}</td>
                    <td className={`${td} text-right tabular-nums`}>{nr(l.cant)}</td>
                    <td className={`${td} text-right tabular-nums`}>{nr(done(m, id))}</td>
                    <td className={`${td} text-right`}>
                      <PctPill p={l.cant ? Math.min(1, done(m, id) / l.cant) : 0} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

// Documentul unei situații de lucrări, așa cum pleacă la semnat: antet,
// tabel pe capitole (ca în tracker), total și semnături. Același document
// în modulul „Situații" și în fila „Situații de lucrări" a trackerului.
import { forwardRef } from 'react'
import { linesOf, peCapitole, r2, titluCap, type Side, type SitModel } from '../../domain/situatii'
import { num } from '../../lib/format'
import { nr as cant } from '../project/tracker/bits'

const zi = (iso: string) => `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

export interface DocData {
  side: Side
  nr: number
  /** lucrări executate până la */
  date: string
  proiect: string
  job: string
  client: string
  sub: string
  /** modelul trackerului; gol = situație fără tracker (o singură linie) */
  s: SitModel | null
  lines: Record<string, number>
  adit: Record<string, number>
  /** situația fără tracker: lucrările, pe scurt, și valoarea */
  text?: string
  val: number
  contracte: string[]
  ciorna?: boolean
}

const SOCEND = 'Socend Construct SRL'
/** „Contract nr. 241 / 19.08.2026" și „241" ajung la fel: „241 / 19.08.2026", „241". */
const faraPrefix = (c: string) => c.replace(/^contract(ul)?\s*(nr\.?)?\s*/i, '')
const C = 'border border-line-3 px-2 py-1.5 align-top'
const R = `${C} r text-right tabular-nums`

/** Deschide documentul într-o fereastră nouă, gata de printat. */
export function printeazaDoc(el: HTMLElement | null, titlu: string) {
  const w = window.open('', '_blank')
  if (!w || !el) return
  w.document.write(`<!doctype html><html lang="ro"><head><meta charset="utf-8"><title>${titlu}</title>
    <style>@page{size:A4;margin:16mm}body{font:11px/1.4 Inter,system-ui,sans-serif;color:#16181c;margin:0}
    table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:4px 6px;vertical-align:top}
    th{background:#f2f1ea;text-align:left}.r{text-align:right}.cap td{background:#f7f6f0;font-weight:700}
    h1{font-size:15px;text-align:center;margin:10px 0 2px}p{margin:3px 0}.c{text-align:center}
    .meta{display:flex;justify-content:space-between;gap:16px;margin:14px 0 10px}
    .sign{display:flex;justify-content:space-between;gap:24px;margin-top:40px;page-break-inside:avoid}
    .ciorna{display:none}tfoot td{font-weight:700}</style></head><body>${el.innerHTML}</body></html>`)
  w.document.close()
  w.focus()
  w.print()
}

interface Rand {
  key: string
  den: string
  um: string
  ctr: number
  q: number
  pu: number
}

function randuri(d: DocData): { titlu?: string; rows: Rand[] }[] {
  if (!d.s) return [{ rows: [{ key: 'm', den: d.text || 'Lucrări executate', um: 'ans', ctr: 1, q: 1, pu: d.val }] }]
  const s = d.s
  const g: { titlu?: string; rows: Rand[] }[] = peCapitole(linesOf(s, d.side)).map((x) => ({
    titlu: x.cap ? titluCap(x.cap) : undefined,
    rows: x.rows.map((l) => ({
      key: l.id,
      den: x.cap ? (l.nume ?? l.den) : l.den,
      um: l.um,
      ctr: l.cant,
      q: d.lines[l.id] ?? 0,
      pu: l.pret[d.side],
    })),
  }))
  if (d.side === 'client' && s.adit.length)
    g.push({
      titlu: 'Lucrări adiționale',
      rows: s.adit.map((a) => ({ key: `a${a.id}`, den: a.label, um: a.um, ctr: a.cant, q: d.adit[a.id] ?? 0, pu: a.pu })),
    })
  return g
}

function Semn({ rol, cine, nume, data }: { rol: string; cine: string; nume: string[]; data: string }) {
  return (
    <div className="min-w-0">
      <b>
        {rol} ({cine})
      </b>
      {(nume.length ? nume : ['']).map((n, i) => (
        <p key={i} className="mt-1">
          {n || '\u00a0'}
          <br />
          {data}
        </p>
      ))}
    </div>
  )
}

export const DocSituatie = forwardRef<HTMLDivElement, { d: DocData }>(function DocSituatie({ d }, ref) {
  const sub = d.side === 'sub'
  const grupe = randuri(d)
  const sem = d.s?.head.semnaturi
  const total = r2(grupe.reduce((a, g) => a + g.rows.reduce((b, x) => b + r2(x.q * x.pu), 0), 0))
  const cuCap = grupe.some((g) => g.titlu)
  let i = 0
  return (
    <div ref={ref} className="text-[12.5px] leading-[1.45] text-ink-1">
      {d.ciorna && (
        <p className="ciorna mb-3 inline-block rounded-chip bg-warn-bg px-2 py-0.5 text-pill font-bold uppercase tracking-[0.06em] text-ink-1">Ciornă</p>
      )}
      <p className="c text-center font-bold uppercase">{`${d.proiect} | ${d.job}`}</p>
      <h1 className="mt-2 text-center text-[17px] font-bold tracking-[0.01em]">
        {sub ? 'SITUAȚIE DE PLATĂ' : 'SITUAȚIE DE LUCRĂRI'} NR. {d.nr}
      </h1>
      <p className="c text-center text-ink-2">
        {d.contracte.length ? `Conform Contract nr. ${d.contracte.map(faraPrefix).join(' și nr. ')} · ` : ''}Prețuri în lei, fără TVA
      </p>
      <div className="meta my-4 flex flex-wrap justify-between gap-x-6 gap-y-1">
        <span>
          Executant: <b>{sub ? d.sub : SOCEND}</b>
        </span>
        <span>
          Beneficiar: <b>{sub ? SOCEND : d.client}</b>
        </span>
        <span>
          Lucrări executate până la: <b>{zi(d.date)}</b>
        </span>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-paper-1 text-left">
            <th className={C}>Nr.</th>
            <th className={C}>Denumire lucrare</th>
            <th className={C}>UM</th>
            <th className={R}>Cant. contract</th>
            <th className={R}>Cant. executată</th>
            <th className={R}>PU (lei)</th>
            <th className={R}>Valoare (lei)</th>
          </tr>
        </thead>
        <tbody>
          {grupe.map((g, gi) => {
            const vg = r2(g.rows.reduce((a, x) => a + r2(x.q * x.pu), 0))
            return [
              g.titlu && (
                <tr key={`c${gi}`} className="cap bg-paper-1 font-bold">
                  <td className={C} colSpan={6}>
                    {g.titlu}
                  </td>
                  <td className={R}>{vg ? num(vg, 2) : ''}</td>
                </tr>
              ),
              ...g.rows.map((x) => {
                i++
                return (
                  <tr key={x.key}>
                    <td className={C}>{i}</td>
                    <td className={`${C} ${cuCap ? 'pl-4' : ''}`}>{x.den}</td>
                    <td className={C}>{x.um}</td>
                    <td className={R}>{cant(x.ctr)}</td>
                    <td className={R}>{x.q ? cant(x.q) : ''}</td>
                    <td className={R}>{num(x.pu, 2)}</td>
                    <td className={R}>{x.q ? num(r2(x.q * x.pu), 2) : ''}</td>
                  </tr>
                )
              }),
            ]
          })}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <td className={C} colSpan={6}>
              TOTAL {sub ? 'DE PLATĂ' : 'SITUAȚIE'} (lei, fără TVA)
            </td>
            <td className={R}>{num(total, 2)}</td>
          </tr>
        </tfoot>
      </table>
      {/* semnăturile apar doar pe foaia printată */}
      <div className="sign hidden">
        {sub ? (
          <>
            <Semn rol="Executant" cine={d.sub} nume={sem?.sub ? [sem.sub] : []} data={zi(d.date)} />
            <Semn rol="Beneficiar" cine={SOCEND} nume={sem?.socend ?? []} data={zi(d.date)} />
          </>
        ) : (
          <>
            <Semn rol="Executant" cine={SOCEND} nume={sem?.socend[0] ? [sem.socend[0]] : []} data={zi(d.date)} />
            <Semn rol="Beneficiar" cine={d.client} nume={sem?.adc ? [sem.adc] : []} data={zi(d.date)} />
          </>
        )}
      </div>
    </div>
  )
})

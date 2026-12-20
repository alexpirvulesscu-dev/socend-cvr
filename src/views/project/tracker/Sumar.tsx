// Fila „Sumar": patru cifre, progresul pe lucrări, pe secțiuni și căminele.
import { useState } from 'react'
import { Card, Pill } from '../../../components/ui'
import { STARE_LABEL } from '../../../domain/tracker'
import { groupSt, isDoneRow, progress, rowSt, segPct, stagesOf, tot, wKey } from '../../../domain/trackerV2'
import { DASH, num, pct } from '../../../lib/format'
import { useComplet } from '../../../lib/nivel'
import { DonutPct, FracPill, STARE_TONE, Tile, ToggleBtn, lenM, ml1 } from './bits'
import type { T2 } from './state'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function Sumar({ t, hours }: { t: T2; hours: number | null }) {
  const { model, values: v, data } = t
  const complet = useComplet()
  const cfg = data.tracker.config
  const pr = progress(v, model)
  const segs = model.groups.filter((g) => g.kind === 'seg')
  const done = segs.filter((g) => groupSt(v, g) === 'done').length
  const inLucru = segs.filter((g) => groupSt(v, g) === 'ip').length
  const [hide, setHide] = useState(false)
  const shown = segs.filter((g) => !(hide && groupSt(v, g) === 'done'))
  const pts = model.groups.find((g) => g.kind === 'pts')

  // pe lucrări: cantitatea = suma lungimilor secțiunilor care au lucrarea
  const perStage = cfg.stages.map((st) => {
    let total = 0
    let x = 0
    for (const s of data.segments) {
      if (!stagesOf(cfg, s.kind).includes(st.id)) continue
      total += s.length_m
      x += Math.min(s.length_m, tot(v, wKey(s.code, st.id)))
    }
    return { st, total, x }
  })
  const ptsDone = pts ? pts.rows.filter((r) => isDoneRow(v, r)).length : 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Progres" value={pct(pr.pct)} bar={pr.pct} sub={`${pr.done} din ${pr.n} lucrări`} />
        <Tile label="Secțiuni complete" value={`${done} / ${segs.length}`} bar={segs.length ? done / segs.length : 0} sub={`În lucru: ${inLucru}`} />
        {complet && <Tile label="Ore lucrate" value={hours === null ? DASH : num(hours)} sub="din Pontaj" />}
      </div>

      <Card title="Progres pe lucrări">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Lucrare</th>
                <th className={`${th} text-right`}>Cantitate</th>
                <th className={`${th} text-right`}>Executat</th>
                <th className={`${th} text-right`}>Rămas</th>
                <th className={`${th} text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {perStage.map((o) => (
                <tr key={o.st.id}>
                  <td className={`${td} font-semibold text-ink-1`}>{o.st.label}</td>
                  <td className={`${td} text-right`}>{ml1(o.total)}</td>
                  <td className={`${td} text-right`}>{ml1(o.x)}</td>
                  <td className={`${td} text-right`}>{ml1(Math.max(0, o.total - o.x))}</td>
                  <td className={`${td} text-right`}>
                    <DonutPct p={o.total ? o.x / o.total : 0} title={o.st.label} />
                  </td>
                </tr>
              ))}
              {pts && (
                <tr>
                  <td className={`${td} font-semibold text-ink-1`}>{pts.name}</td>
                  <td className={`${td} text-right`}>{pts.rows.length} buc</td>
                  <td className={`${td} text-right`}>{ptsDone} buc</td>
                  <td className={`${td} text-right`}>{pts.rows.length - ptsDone} buc</td>
                  <td className={`${td} text-right`}>
                    <DonutPct p={pts.rows.length ? ptsDone / pts.rows.length : 0} title={pts.name} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Progres pe secțiuni"
        action={
          <ToggleBtn on={hide} onClick={() => setHide(!hide)} disabled={!hide && !done}>
            {hide ? `Arată secțiunile terminate (${done})` : 'Ascunde secțiunile terminate'}
          </ToggleBtn>
        }
      >
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Secțiune</th>
                <th className={`${th} text-center`}>Terminate</th>
                <th className={th}>Rămas</th>
                <th className={`${th} text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => {
                const dn = g.rows.filter((r) => isDoneRow(v, r)).length
                const left = g.rows.filter((r) => !isDoneRow(v, r))
                return (
                  <tr key={g.id}>
                    <td className={td}>
                      <p className="flex items-center gap-2 font-semibold text-ink-1">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.typeColor(g.seg!.kind) }} />
                        {g.name}
                      </p>
                      <p className="pl-[18px] text-sub text-ink-3">
                        {lenM(g.seg!.length_m)} · {g.sub}
                      </p>
                    </td>
                    <td className={`${td} text-center`}>
                      <FracPill n={dn} t={g.rows.length} />
                    </td>
                    <td className={`${td} text-sub text-ink-3`}>{left.length ? left.map((r) => r.label).join(', ') : DASH}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      <DonutPct p={segPct(v, g)} title={g.name} />
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={4} className={`${td} text-ink-3`}>
                    Toate secțiunile sunt terminate.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {pts && (
        <Card title={pts.name}>
          <div className="-mx-2.5 overflow-x-auto">
            <table className="w-full text-row">
              <thead>
                <tr>
                  <th className={th}>Lucrare</th>
                  <th className={th}>Stare</th>
                  <th className={th}>Note</th>
                </tr>
              </thead>
              <tbody>
                {pts.rows.map((r) => {
                  const s = rowSt(v, r)
                  return (
                    <tr key={r.key}>
                      <td className={td}>
                        <p className="font-semibold text-ink-1">{r.point!.name}</p>
                        {r.point!.location && <p className="text-sub text-ink-3">{r.point!.location}</p>}
                      </td>
                      <td className={td}>
                        <Pill tone={STARE_TONE[s]}>{STARE_LABEL[s]}</Pill>
                      </td>
                      <td className={`${td} max-w-[70ch] whitespace-pre-wrap break-words text-sub text-ink-2`}>{r.point!.note}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

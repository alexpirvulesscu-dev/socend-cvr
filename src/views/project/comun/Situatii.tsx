// Fila „Situații de lucrări", comună trackerelor cu bani: două butoane,
// beneficiar și subcontractor, cu aceeași pagină. Sus cifrele, apoi tabelul cu
// măsurătorile (M1, M2...), iar M1 deschide documentul, care se poate printa.
// La subcontractor, dedesubt, plățile și reținerile. Trackerul își dă
// rândurile prin `SitModel` (domain/situatii).
import { useRef, useState } from 'react'
import { Card, SegmentedControl } from '../../../components/ui'
import { addMeasurement, addPayment, deleteMeasurement, deletePayment } from '../../../data/fundatii'
import {
  bani,
  contract,
  contracteIn,
  linesOf,
  masAditCum,
  masCum,
  masOf,
  propunere,
  r2,
  valEarned,
  valMas,
  valMasCum,
  type Measurement,
  type Payment,
  type Side,
  type SitModel,
} from '../../../domain/situatii'
import { DASH, num, toNum } from '../../../lib/format'
import { dt, nr } from '../tracker/bits'

const lei2 = (n: number) => `${num(n, 2)} lei`
const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e))

/** Ce primește fila: modelul și scrierile pentru măsurători și plăți. */
export interface SitProps {
  s: SitModel
  trackerId: string
  today: string
  setMas: (mas: Measurement[]) => void
  setPlati: (plati: Payment[]) => void
}

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'
const btn = 'h-10 rounded-btn border border-line-2 bg-paper-0 px-4 text-row font-semibold text-ink-2 hover:bg-paper-1 disabled:opacity-45'
const btnP = 'h-10 rounded-btn bg-accent px-4 text-row font-semibold text-paper-0 hover:bg-accent-hover disabled:opacity-45'
const field = 'h-10 w-full min-w-0 rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent'

function addDay(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

interface Draft {
  de: string
  pana: string
  lines: Record<string, number>
  adit: Record<string, number>
  manual: boolean
}

export function Situatii(t: SitProps) {
  const cfg = t.s.head
  const [side, setSide] = useState<Side>('client')
  return (
    <div className="space-y-4">
      {cfg.sub && (
        <SegmentedControl
          value={side}
          onChange={setSide}
          options={[
            { value: 'client', label: `Beneficiar ${cfg.client}` },
            { value: 'sub', label: `Subcontractor ${cfg.sub}` },
          ]}
        />
      )}
      <Parte key={side} t={t} side={side} />
    </div>
  )
}

function Parte({ t, side }: { t: SitProps; side: Side }) {
  const { s: m, today } = t
  const cfg = m.head
  const sub = side === 'sub'
  const M = masOf(m, side)
  const c = bani(m)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [docNr, setDocNr] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const nume = sub ? cfg.sub : cfg.client
  const ctr = contract(m, side)
  const cum = valMasCum(m, side)

  const stats: [string, number, boolean?][] = sub
    ? [
        ['Contract', c.sub.contract],
        ['Măsurat', c.sub.masurat],
        ['Plătit', c.sub.platit],
        ['Rețineri', c.sub.retineri],
        ['Rest de plată', c.sub.restDePlata, true],
      ]
    : [
        ['Contract', c.client.contract],
        ['Executat', c.client.executat],
        ['Măsurat', c.client.masurat],
        ['Rămas de măsurat', c.client.ramasDeMasurat, true],
      ]

  function nou() {
    const last = M[M.length - 1]
    const de = last ? addDay(last.date_to, 1) : cfg.start
    const pana = today < de ? de : today
    setDraft({ de, pana, ...propunere(m, side, pana), manual: false })
    setDocNr(null)
    setErr(null)
  }

  async function salveaza() {
    if (!draft) return
    const clean = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v))
    const nrNou = (M[M.length - 1]?.nr ?? 0) + 1
    setBusy(true)
    try {
      const row = await addMeasurement(t.trackerId, {
        party: side,
        nr: nrNou,
        date_from: draft.de,
        date_to: draft.pana,
        lines: clean(draft.lines),
        adit: sub ? {} : clean(draft.adit),
        manual: draft.manual,
      })
      t.setMas([...m.mas, row])
      setDraft(null)
      setDocNr(nrNou)
      setErr(null)
    } catch (e) {
      setErr(`Nu s-a salvat: ${errMsg(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function sterge(x: Measurement) {
    setBusy(true)
    try {
      await deleteMeasurement(x.id)
      t.setMas(m.mas.filter((y) => y.id !== x.id))
      setDocNr(null)
    } catch (e) {
      setErr(`Nu s-a șters: ${errMsg(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const docM = docNr !== null ? M.find((x) => x.nr === docNr) : undefined

  return (
    <>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line-2 bg-line-1 shadow-e1 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {stats.map(([l, v, key]) => (
          <div key={l} className={`flex flex-col gap-1 p-4 ${key ? 'bg-accent-soft' : 'bg-paper-0'}`}>
            <span className="text-sub font-medium text-ink-3">{l}</span>
            <span className={`text-stat-sm font-bold tracking-[-0.02em] tabular-nums ${key ? 'text-accent-ink' : 'text-ink-1'}`}>
              {num(v, 2)}
            </span>
          </div>
        ))}
      </div>

      {err && <p className="rounded-btn bg-neg-bg px-3 py-2 text-row text-neg">{err}</p>}

      {draft && (
        <DraftCard
          t={t}
          side={side}
          nrNou={(M[M.length - 1]?.nr ?? 0) + 1}
          draft={draft}
          setDraft={setDraft}
          busy={busy}
          onSave={() => void salveaza()}
        />
      )}

      <Card
        title={`${sub ? 'Situații de plată' : 'Situații de lucrări'} · ${nume}`}
        action={
          <button type="button" className={btnP} disabled={!!draft} onClick={nou}>
            Măsurătoare nouă
          </button>
        }
      >
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>{m.colLabel}</th>
                <th className={`${th} !text-right`}>Preț (lei)</th>
                <th className={`${th} !text-right`}>Contract</th>
                {M.map((x) => (
                  <th key={x.id} className={`${th} !text-right`}>
                    <button
                      type="button"
                      onClick={() => setDocNr(docNr === x.nr ? null : x.nr)}
                      aria-pressed={docNr === x.nr}
                      className="font-semibold text-accent-ink underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                    >
                      M{x.nr}
                    </button>
                    <span className="block text-meta font-normal normal-case tracking-normal text-ink-3">{dt(x.date_to).slice(0, 5)}</span>
                  </th>
                ))}
                <th className={`${th} !text-right`}>Cumulat</th>
                <th className={`${th} !text-right`}>Rest</th>
                <th className={`${th} !text-right`}>Executat la zi</th>
              </tr>
            </thead>
            <tbody>
              {linesOf(m, side).map((x) => {
                const k = masCum(m, side, x.id)
                const e = m.earned(side, x.id)
                return (
                  <tr key={x.id}>
                    <td className={td}>
                      <span className="font-semibold text-ink-1">{x.short}</span>
                      {x.sub && <span className="text-ink-2 max-sm:hidden"> · {x.sub}</span>}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{num(x.pret[side], 2)}</td>
                    <td className={`${td} text-right tabular-nums`}>{nr(x.cant)}</td>
                    {M.map((y) => (
                      <td key={y.id} className={`${td} text-right tabular-nums`}>
                        {y.lines[x.id] ? nr(y.lines[x.id]) : <span className="text-ink-4">·</span>}
                      </td>
                    ))}
                    <td className={`${td} text-right font-semibold tabular-nums`}>{nr(k)}</td>
                    <td className={`${td} text-right tabular-nums`}>{nr(m.rq(x.cant - k))}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {x.liber ? DASH : nr(e)}
                      {!x.liber && k > e && <span className="ml-1.5 rounded-pill bg-warn-bg px-1.5 py-0.5 text-meta font-semibold text-warn-pill">avans</span>}
                    </td>
                  </tr>
                )
              })}
              {!sub &&
                m.adit.map((x) => {
                  const k = masAditCum(m, x.id)
                  return (
                    <tr key={x.id}>
                      <td className={td}>
                        <span className="font-semibold text-ink-1">Adițional</span>
                        <span className="text-ink-2"> · {x.label}</span>
                      </td>
                      <td className={`${td} text-right tabular-nums`}>{num(x.pu, 2)}</td>
                      <td className={`${td} text-right tabular-nums`}>{nr(x.cant)}</td>
                      {M.map((y) => (
                        <td key={y.id} className={`${td} text-right tabular-nums`}>
                          {y.adit[x.id] ? nr(y.adit[x.id]) : <span className="text-ink-4">·</span>}
                        </td>
                      ))}
                      <td className={`${td} text-right font-semibold tabular-nums`}>{nr(k)}</td>
                      <td className={`${td} text-right tabular-nums`}>{nr(r2(x.cant - k))}</td>
                      <td className={`${td} text-right tabular-nums`}>{nr(m.aditExec(x.id))}</td>
                    </tr>
                  )
                })}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-ink-1">
                <td className={td}>Valoare (lei, fără TVA)</td>
                <td className={td} />
                <td className={`${td} text-right tabular-nums`}>{num(ctr, 2)}</td>
                {M.map((y) => (
                  <td key={y.id} className={`${td} text-right tabular-nums`}>
                    {num(valMas(m, side, y), 2)}
                  </td>
                ))}
                <td className={`${td} text-right tabular-nums`}>{num(cum, 2)}</td>
                <td className={`${td} text-right tabular-nums`}>{num(r2(ctr - cum), 2)}</td>
                <td className={`${td} text-right tabular-nums`}>{num(valEarned(m, side), 2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {M.length === 0 && <p className="mt-3 text-row text-ink-3">Nicio măsurătoare.</p>}
      </Card>

      {docM && (
        <Doc
          t={t}
          side={side}
          x={docM}
          last={docM.nr === M[M.length - 1]?.nr}
          busy={busy}
          onDelete={() => void sterge(docM)}
          onClose={() => setDocNr(null)}
        />
      )}

      {sub && <Plati t={t} />}
    </>
  )
}

function DraftCard({
  t,
  side,
  nrNou,
  draft,
  setDraft,
  busy,
  onSave,
}: {
  t: SitProps
  side: Side
  nrNou: number
  draft: Draft
  setDraft: (d: Draft | null) => void
  busy: boolean
  onSave: () => void
}) {
  const { s: m, today } = t
  const cfg = m.head
  const edit = side === 'sub' || !!m.manualClient
  let total = 0
  let cantTot = 0
  const rows = linesOf(m, side).map((x) => {
    const v = draft.lines[x.id] ?? 0
    const val = r2(v * x.pret[side])
    total += val
    cantTot += Math.abs(v)
    return { x, v, val, e: m.earned(side, x.id, draft.pana), c: masCum(m, side, x.id) }
  })
  const arows =
    side === 'client'
      ? m.adit.map((x) => {
          const v = draft.adit[x.id] ?? 0
          const val = r2(v * x.pu)
          total += val
          cantTot += Math.abs(v)
          return { x, v, val }
        })
      : []
  total = r2(total)

  return (
    <div className="rounded-card border-2 border-accent bg-paper-0 p-5 shadow-e1">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-card font-semibold text-ink-1">
          Măsurătoarea {nrNou} · {side === 'client' ? cfg.client : cfg.sub}
        </h3>
        <label className="flex flex-col gap-1 text-sub text-ink-3">
          Lucrări executate până la data
          <input
            type="date"
            value={draft.pana}
            min={draft.de}
            max={today}
            onChange={(e) => {
              const pana = e.target.value
              if (pana) setDraft({ ...draft, pana, ...propunere(m, side, pana), manual: false })
            }}
            className={field}
          />
        </label>
      </div>
      <div className="-mx-2.5 overflow-x-auto">
        <table className="w-full text-row">
          <thead>
            <tr>
              <th className={th}>{m.colLabel}</th>
              <th className={`${th} !text-right`}>Executat la {dt(draft.pana)}</th>
              <th className={`${th} !text-right`}>Măsurat anterior</th>
              <th className={`${th} !text-right`}>Acum</th>
              <th className={`${th} !text-right`}>Valoare (lei)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ x, v, val, e, c }) => (
              <tr key={x.id}>
                <td className={td}>
                  <span className="font-semibold text-ink-1">{x.short}</span>
                  {x.sub && <span className="text-ink-2 max-sm:hidden"> · {x.sub}</span>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{x.liber ? DASH : nr(e)}</td>
                <td className={`${td} text-right tabular-nums`}>{nr(c)}</td>
                <td className={`${td} text-right`}>
                  {edit ? (
                    <span className="inline-flex items-center gap-1.5">
                      {v < 0 && (
                        <span className="rounded-pill bg-warn-bg px-1.5 py-0.5 text-meta font-semibold text-warn-pill">regularizare</span>
                      )}
                      <input
                        type="number"
                        step={m.step}
                        value={v}
                        aria-label={`Cantitate acum ${x.id}`}
                        onChange={(ev) =>
                          setDraft({ ...draft, lines: { ...draft.lines, [x.id]: m.rq(toNum(ev.target.value)) }, manual: true })
                        }
                        className="h-9 w-24 rounded-btn border border-line-2 bg-paper-0 px-2 text-right tabular-nums focus:border-accent"
                      />
                    </span>
                  ) : (
                    <b className="tabular-nums">{nr(v)}</b>
                  )}
                </td>
                <td className={`${td} text-right tabular-nums`}>{num(val, 2)}</td>
              </tr>
            ))}
            {arows.map(({ x, v, val }) => (
              <tr key={x.id}>
                <td className={td}>
                  <span className="font-semibold text-ink-1">Adițional</span>
                  <span className="text-ink-2"> · {x.label}</span>
                </td>
                <td className={`${td} text-right tabular-nums`}>{nr(m.aditExec(x.id, draft.pana))}</td>
                <td className={`${td} text-right tabular-nums`}>{nr(masAditCum(m, x.id))}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{nr(v)}</td>
                <td className={`${td} text-right tabular-nums`}>{num(val, 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold text-ink-1">
              <td className={td} colSpan={4}>
                Total de plată (fără TVA)
              </td>
              <td className={`${td} text-right tabular-nums`}>{num(total, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {cantTot === 0 && (
        <p className="mt-3 text-row text-ink-3">{side === 'client' ? m.nimicClient : 'Nimic nou de măsurat.'}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btn} onClick={() => setDraft(null)}>
          Renunță
        </button>
        <button type="button" className={btnP} disabled={cantTot === 0 || busy} onClick={onSave}>
          Salvează măsurătoarea
        </button>
      </div>
    </div>
  )
}

/** Documentul unei măsurători: situația de lucrări / de plată, gata de printat. */
function Doc({
  t,
  side,
  x,
  last,
  busy,
  onDelete,
  onClose,
}: {
  t: SitProps
  side: Side
  x: Measurement
  last: boolean
  busy: boolean
  onDelete: () => void
  onClose: () => void
}) {
  const m = t.s
  const cfg = m.head
  const sub = side === 'sub'
  const ref = useRef<HTMLDivElement>(null)
  const [armed, setArmed] = useState(false)
  const contracte = contracteIn(m, x)
  let i = 0
  const cell = 'border border-[#d8d7cc] px-2 py-1.5'

  function printeaza() {
    const w = window.open('', '_blank')
    if (!w || !ref.current) return
    w.document.write(`<!doctype html><html lang="ro"><head><meta charset="utf-8"><title>${sub ? 'Situație de plată' : 'Situație de lucrări'} M${x.nr}</title>
      <style>body{font:12px/1.4 Inter,system-ui,sans-serif;color:#16181c;margin:24px}table{border-collapse:collapse;width:100%}
      th,td{border:1px solid #999;padding:4px 6px;vertical-align:top}th{background:#f2f1ea;text-align:left}.r{text-align:right}
      h4{text-align:center;margin:4px 0}p{margin:4px 0}.meta{display:flex;justify-content:space-between;margin:10px 0}
      .sign{display:flex;justify-content:space-between;margin-top:36px}</style></head><body>${ref.current.innerHTML}</body></html>`)
    w.document.close()
    w.focus()
    w.print()
  }

  return (
    <Card
      title={`Document · Măsurătoarea ${x.nr}`}
      action={
        <div className="flex flex-wrap gap-2">
          {last && (
            <button
              type="button"
              className={`${btn} hover:!bg-neg-bg hover:text-neg`}
              disabled={busy}
              onClick={() => {
                if (!armed) {
                  setArmed(true)
                  window.setTimeout(() => setArmed(false), 4000)
                  return
                }
                onDelete()
              }}
            >
              {armed ? 'Sigur? Șterge' : 'Șterge măsurătoarea'}
            </button>
          )}
          <button type="button" className={btn} onClick={printeaza}>
            Printează
          </button>
          <button type="button" className={btn} onClick={onClose}>
            Închide
          </button>
        </div>
      }
    >
      {x.manual && <p className="mb-3 text-sub text-ink-3">Cantități stabilite manual</p>}
      <div className="overflow-x-auto">
        <div ref={ref} className="min-w-[720px] text-row text-ink-1">
          <p className="text-center font-bold">{`${cfg.proiect} | ${cfg.job}`.toUpperCase()}</p>
          <h4 className="mt-1 text-center font-bold">
            {sub ? 'SITUAȚIE DE PLATĂ' : 'SITUAȚIE DE LUCRĂRI'} - MĂSURĂTOAREA {x.nr}
          </h4>
          <p className="text-center text-ink-3">
            {sub && contracte.length ? `Conform Contract nr ${contracte.join(' și nr ')}` : 'Prețuri în lei, fără TVA'}
          </p>
          <div className="meta my-3 flex flex-wrap justify-between gap-2">
            <span>
              {sub ? 'Subcontractor' : 'Beneficiar'}: <b>{sub ? cfg.sub : cfg.client}</b>
            </span>
            <span>
              Măsurătoarea nr.: <b>{x.nr}</b>
            </span>
            <span>
              Perioada:{' '}
              <b>
                {dt(x.date_from)}-{dt(x.date_to)}
              </b>
            </span>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-paper-1 text-left">
                <th className={cell}>Nr.</th>
                <th className={cell}>Denumire lucrare</th>
                <th className={cell}>UM</th>
                <th className={`${cell} r text-right`}>Cant. contract</th>
                <th className={`${cell} r text-right`}>Cant. executată</th>
                <th className={`${cell} r text-right`}>PU (lei)</th>
                <th className={`${cell} r text-right`}>Valoare (lei)</th>
              </tr>
            </thead>
            <tbody>
              {linesOf(m, side).map((y) => {
                const v = x.lines[y.id] ?? 0
                i++
                return (
                  <tr key={y.id}>
                    <td className={cell}>{i}</td>
                    <td className={cell}>{y.den}</td>
                    <td className={cell}>{y.um}</td>
                    <td className={`${cell} r text-right tabular-nums`}>{nr(y.cant)}</td>
                    <td className={`${cell} r text-right tabular-nums`}>{v ? nr(v) : ''}</td>
                    <td className={`${cell} r text-right tabular-nums`}>{num(y.pret[side], 2)}</td>
                    <td className={`${cell} r text-right tabular-nums`}>{v ? num(r2(v * y.pret[side]), 2) : ''}</td>
                  </tr>
                )
              })}
              {!sub &&
                m.adit.map((y) => {
                  const v = x.adit[y.id] ?? 0
                  i++
                  return (
                    <tr key={y.id}>
                      <td className={cell}>{i}</td>
                      <td className={cell}>{y.label} (lucrare adițională)</td>
                      <td className={cell}>{y.um}</td>
                      <td className={`${cell} r text-right tabular-nums`}>{nr(y.cant)}</td>
                      <td className={`${cell} r text-right tabular-nums`}>{v ? nr(v) : ''}</td>
                      <td className={`${cell} r text-right tabular-nums`}>{num(y.pu, 2)}</td>
                      <td className={`${cell} r text-right tabular-nums`}>{v ? num(r2(v * y.pu), 2) : ''}</td>
                    </tr>
                  )
                })}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td className={cell} colSpan={6}>
                  TOTAL DE PLATĂ (lei, fără TVA)
                </td>
                <td className={`${cell} r text-right tabular-nums`}>{num(valMas(m, side, x), 2)}</td>
              </tr>
            </tfoot>
          </table>
          <div className="sign mt-8 flex justify-between gap-6">
            {sub ? (
              <>
                <div>
                  <b>Executant ({cfg.sub})</b>
                  <br />
                  {cfg.semnaturi.sub}
                  <br />
                  {dt(x.date_to)}
                </div>
                <div>
                  <b>Beneficiar (Socend Construct SRL)</b>
                  {cfg.semnaturi.socend.map((n) => (
                    <p key={n}>
                      {n}
                      <br />
                      {dt(x.date_to)}
                    </p>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div>
                  <b>Executant (Socend Construct SRL)</b>
                  <br />
                  {cfg.semnaturi.socend[0]}
                  <br />
                  {dt(x.date_to)}
                </div>
                <div>
                  <b>Beneficiar ({cfg.client})</b>
                  <br />
                  {cfg.semnaturi.adc}
                  <br />
                  {dt(x.date_to)}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

/** Plăți și rețineri către subcontractor: o listă și un formular. */
function Plati({ t }: { t: SitProps }) {
  const { today } = t
  const plati = t.s.plati
  const [date, setDate] = useState(today)
  const [tip, setTip] = useState('plata')
  const [suma, setSuma] = useState('')
  const [nota, setNota] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const list = [...plati].sort((a, b) => a.pay_date.localeCompare(b.pay_date))

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const s = r2(toNum(suma))
    if (!(s > 0) || !date) {
      setErr('Scrie data și o sumă mai mare decât 0.')
      return
    }
    setBusy(true)
    try {
      const row = await addPayment(t.trackerId, {
        kind: tip === 'plata' ? 'plata' : 'retinere',
        reason: tip === 'plata' ? null : tip,
        pay_date: date,
        amount: s,
        note: nota.trim() || null,
      })
      t.setPlati([...plati, row])
      setSuma('')
      setNota('')
      setErr(null)
    } catch (e2) {
      setErr(`Nu s-a salvat: ${errMsg(e2)}`)
    } finally {
      setBusy(false)
    }
  }

  async function del(id: string) {
    if (armed !== id) {
      setArmed(id)
      window.setTimeout(() => setArmed((a) => (a === id ? null : a)), 4000)
      return
    }
    setArmed(null)
    try {
      await deletePayment(id)
      t.setPlati(plati.filter((x) => x.id !== id))
    } catch (e) {
      setErr(`Nu s-a șters: ${errMsg(e)}`)
    }
  }

  return (
    <Card title="Plăți și rețineri">
      {list.length > 0 ? (
        <div className="-mx-2.5 mb-4 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Data</th>
                <th className={th}>Tip</th>
                <th className={th}>Notă</th>
                <th className={`${th} !text-right`}>Suma (lei)</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td className={`${td} tabular-nums`}>{dt(p.pay_date)}</td>
                  <td className={td}>{p.kind === 'plata' ? 'Plată' : `Reținere · ${p.reason ?? DASH}`}</td>
                  <td className={`${td} text-ink-2`}>{p.note}</td>
                  <td className={`${td} text-right tabular-nums`}>{lei2(p.amount)}</td>
                  <td className={`${td} text-right`}>
                    <button
                      type="button"
                      onClick={() => void del(p.id)}
                      aria-label="Șterge rândul"
                      className="rounded px-1.5 text-sub text-ink-3 hover:bg-neg-bg hover:text-neg"
                    >
                      {armed === p.id ? 'Sigur?' : '✕'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mb-4 text-row text-ink-3">Nicio plată și nicio reținere.</p>
      )}
      <form onSubmit={(e) => void add(e)} className="flex flex-wrap items-end gap-2.5">
        <label className="flex w-40 flex-col gap-1 text-sub text-ink-3">
          Data
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>
        <label className="flex w-56 flex-col gap-1 text-sub text-ink-3">
          Tip
          <select value={tip} onChange={(e) => setTip(e.target.value)} className={field}>
            <option value="plata">Plată</option>
            <option value="Cazare">Reținere · Cazare</option>
            <option value="Materiale">Reținere · Materiale</option>
            <option value="Salarii">Reținere · Salarii</option>
            <option value="Chirie">Reținere · Chirie</option>
            <option value="Alte costuri">Reținere · Alte costuri</option>
          </select>
        </label>
        <label className="flex w-32 flex-col gap-1 text-sub text-ink-3">
          Suma (lei)
          <input value={suma} onChange={(e) => setSuma(e.target.value)} inputMode="decimal" className={field} />
        </label>
        <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-sub text-ink-3">
          Notă
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} className={field} />
        </label>
        <button type="submit" disabled={busy} className={btnP}>
          Adaugă
        </button>
      </form>
      {err && <p className="mt-2 text-row text-neg">{err}</p>}
    </Card>
  )
}

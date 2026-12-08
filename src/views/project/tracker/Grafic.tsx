// Fila „Grafic de execuție": zile lucrătoare Lu–Vi. Un rând pe secțiune (se
// deschide), cu lucrările ei: oameni, zile și start. Sus, drumul critic: de la
// prima la ultima lucrare rămasă, cu golurile hașurate cu roșu.
import { useState, type CSSProperties } from 'react'
import { Pill } from '../../../components/ui'
import {
  critical,
  endMs,
  groupSt,
  isDoneRow,
  msIso,
  startMs,
  workdays,
  type Plan,
  type Row,
  type Span,
} from '../../../domain/trackerV2'
import { toNum } from '../../../lib/format'
import { STARE_TONE, ToggleBtn, nr } from './bits'
import type { T2 } from './state'

const WD = ['Du', 'Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ']
const fmtD = (ms: number) => {
  const d = new Date(ms)
  return `${WD[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function Grafic({ t }: { t: T2 }) {
  const { model, values: v, sched, base, today } = t
  const { toIdx, idxMs } = workdays(base)
  const [hide, setHide] = useState(true)
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(model.groups.filter((g) => g.kind !== 'x' && g.rows.some((r) => !isDoneRow(v, r))).map((g) => g.id))
  )
  const todayIdx = toIdx(today)
  const todayWd = new Date(today + 'T12:00:00Z').getUTCDay()
  const todayWk = todayWd >= 1 && todayWd <= 5

  const rows = model.tasks.filter((r) => !hide || !isDoneRow(v, r))
  let lo = todayIdx
  let hi = todayIdx + 5
  for (const r of rows) {
    const x = sched.get(r.key)!
    lo = Math.min(lo, Math.floor(x.s))
    hi = Math.max(hi, Math.ceil(x.e))
  }
  lo -= 1
  hi += 2
  const DW = typeof window !== 'undefined' && window.innerWidth < 640 ? 26 : 30
  const TW = (hi - lo) * DW
  const cr = critical(v, model, sched)
  const groups = model.groups.filter((g) => g.kind !== 'x')

  const dayList: number[] = []
  for (let i = lo; i < hi; i++) dayList.push(i)
  const bg = (
    <>
      {dayList
        .filter((i) => new Date(idxMs(i)).getUTCDay() === 1)
        .map((i) => (
          <div key={i} className="absolute inset-y-0 border-l border-line-1" style={{ left: (i - lo) * DW }} />
        ))}
      {todayWk && <div className="absolute inset-y-0 z-[1] w-0.5 bg-accent" style={{ left: (todayIdx - lo + 0.5) * DW }} />}
    </>
  )
  const bar = (x: Span): CSSProperties => ({ left: (x.s - lo) * DW, width: Math.max(4, (x.e - x.s) * DW) })

  function toggle(id: string) {
    const n = new Set(open)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setOpen(n)
  }

  const left = 'sticky left-0 z-[2] min-w-0 border-b border-r border-line-1 bg-paper-0 px-2.5'
  const track = 'relative border-b border-line-1'
  const cols = 'grid grid-cols-[minmax(0,1fr)_34px_40px] sm:grid-cols-[minmax(0,1fr)_46px_52px_124px] items-center gap-1.5'

  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <ToggleBtn on={false} onClick={() => setOpen(new Set(groups.map((g) => g.id)))}>
          Deschide toate
        </ToggleBtn>
        <ToggleBtn on={false} onClick={() => setOpen(new Set())}>
          Închide toate
        </ToggleBtn>
        <ToggleBtn on={hide} onClick={() => setHide(!hide)}>
          Ascunde finalizate
        </ToggleBtn>
      </div>

      <div className="max-h-[calc(100dvh-240px)] min-h-[360px] overflow-auto rounded-card border border-line-2 bg-paper-0">
        <div className="grid grid-cols-[220px_max-content] sm:grid-cols-[460px_max-content]">
          {/* antetul: zilele */}
          <div className={`${left} sticky top-0 z-[4] bg-paper-1 py-1.5 text-th font-semibold uppercase tracking-[0.06em] text-ink-3`}>
            <div className={`${cols} h-full items-end`}>
              <span>Secțiune / lucrare</span>
              <span className="text-center">Oam.</span>
              <span className="text-center">Zile</span>
              <span className="text-center max-sm:hidden">Start</span>
            </div>
          </div>
          <div className="sticky top-0 z-[3] flex border-b border-line-2 bg-paper-1" style={{ width: TW }}>
            {dayList.map((i) => {
              const d = new Date(idxMs(i))
              const mon = d.getUTCDay() === 1
              const isToday = i === todayIdx && todayWk
              return (
                <div
                  key={i}
                  className={`shrink-0 py-1.5 text-center text-meta leading-tight text-ink-3 ${mon ? 'border-l border-line-2' : ''}`}
                  style={{ width: DW }}
                >
                  {WD[d.getUTCDay()]}
                  <b className={`block text-sub font-semibold tabular-nums ${isToday ? 'mx-0.5 rounded bg-accent-soft text-accent-ink' : 'text-ink-1'}`}>
                    {d.getUTCDate()}
                  </b>
                  {mon || i === lo ? String(d.getUTCMonth() + 1).padStart(2, '0') : ''}
                </div>
              )
            })}
          </div>

          {/* drumul critic */}
          {cr && (
            <>
              <div className={`${left} flex min-h-[34px] items-center gap-2 border-b-2 border-b-line-2`}>
                <b className="flex-1 text-row text-ink-1">Drumul critic</b>
                <span className="whitespace-nowrap text-meta tabular-nums text-ink-3 max-sm:hidden">
                  {fmtD(startMs(cr, base))} → {fmtD(endMs(cr, base))}
                </span>
                <Pill tone={cr.gaps.length ? 'neg' : 'pos'}>
                  {cr.gaps.length
                    ? `${cr.gaps.length} ${cr.gaps.length === 1 ? 'gol' : 'goluri'} · ${nr(cr.gapDays)} z`
                    : 'fără goluri'}
                </Pill>
              </div>
              <div className={`${track} border-b-2 border-b-line-2`} style={{ width: TW }}>
                {bg}
                <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-sm bg-ink-1" style={bar(cr)} />
                {cr.gaps.map((g, i) => (
                  <div
                    key={i}
                    title={`Gol: ${fmtD(idxMs(Math.floor(g[0])))} – ${fmtD(idxMs(Math.ceil(g[1]) - 1))}`}
                    className="absolute top-1/2 h-4 -translate-y-1/2 rounded-[3px] border border-neg"
                    style={{
                      left: (g[0] - lo) * DW,
                      width: Math.max(4, (g[1] - g[0]) * DW),
                      background: 'repeating-linear-gradient(45deg, var(--color-neg) 0 3px, var(--color-neg-bg) 3px 7px)',
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {groups.map((g) => {
            const list = rows.filter((r) => r.group === g.id)
            if (!list.length) return null
            const dn = g.rows.filter((r) => isDoneRow(v, r)).length
            const rem = list.filter((r) => !isDoneRow(v, r))
            const rs = rem.map((r) => sched.get(r.key)!)
            const isOpen = open.has(g.id)
            let meta = 'gata'
            if (rs.length) {
              const s = Math.min(...rs.map((x) => x.s))
              const e = Math.max(...rs.map((x) => x.e))
              meta = `${fmtD(startMs({ s, e }, base))} → ${fmtD(endMs({ s, e }, base))}`
            }
            return [
              <div key={`l-${g.id}`} className={`${left} flex min-h-[34px] items-center gap-2`}>
                <button
                  onClick={() => toggle(g.id)}
                  aria-expanded={isOpen}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-row font-bold text-ink-1"
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md bg-segment text-[10px] transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                  >
                    ▶
                  </span>
                  <span className="truncate">
                    {g.name}
                    {g.sub ? ` · ${g.sub}` : ''}
                  </span>
                </button>
                <span className="whitespace-nowrap text-meta tabular-nums text-ink-3 max-sm:hidden">{meta}</span>
                <Pill tone={STARE_TONE[groupSt(v, g)]}>{`${dn}/${g.rows.length}`}</Pill>
              </div>,
              <div key={`t-${g.id}`} className={track} style={{ width: TW }}>
                {bg}
                {rem.map((r) => (
                  <div
                    key={r.key}
                    title={r.label}
                    className="absolute top-1/2 h-3 -translate-y-1/2 rounded-md bg-ink-2 shadow-[0_0_0_1px_var(--color-paper-0)]"
                    style={bar(sched.get(r.key)!)}
                  />
                ))}
              </div>,
              ...(isOpen ? list.map((r) => <WorkRow key={r.key} t={t} r={r} lo={lo} DW={DW} TW={TW} bg={bg} cols={cols} />) : []),
            ]
          })}

          {rows.length === 0 && <div className="col-span-2 p-6 text-row text-ink-3">Toate lucrările sunt finalizate.</div>}
        </div>
      </div>
    </div>
  )
}

function WorkRow({
  t,
  r,
  lo,
  DW,
  TW,
  bg,
  cols,
}: {
  t: T2
  r: Row
  lo: number
  DW: number
  TW: number
  bg: React.ReactNode
  cols: string
}) {
  const x = t.sched.get(r.key)!
  const pl = t.plans.get(r.key) ?? { people: 2, days: 1, start: '', after: '' }
  const done = isDoneRow(t.values, r)
  const s0 = startMs(x, t.base)
  const e0 = endMs(x, t.base)
  const inp =
    'h-[26px] w-full min-w-0 rounded-md border border-line-2 bg-paper-0 px-1 text-center text-sub tabular-nums disabled:opacity-50'
  const save = (p: Partial<Plan>) => void t.setPlan(r.key, { ...pl, ...p })
  return (
    <>
      <div className="sticky left-0 z-[2] border-b border-r border-line-1 bg-paper-1 py-[3px] pl-[34px] pr-2.5">
        <div className={cols}>
          <span
            className={`truncate text-sub font-medium ${done ? 'text-ink-4 line-through' : 'text-ink-1'}`}
            title={`${r.full} · ${fmtD(s0)} → ${fmtD(e0)}`}
          >
            {r.label}
          </span>
          <input
            key={`p${pl.people}`}
            type="number"
            min={0}
            step={1}
            defaultValue={pl.people}
            disabled={done}
            aria-label={`Oameni pentru ${r.full}`}
            onBlur={(e) => {
              const n = Math.max(0, toNum(e.target.value))
              if (n !== pl.people) save({ people: n })
            }}
            className={inp}
          />
          <input
            key={`z${pl.days}`}
            type="number"
            min={0}
            step={0.5}
            defaultValue={pl.days}
            disabled={done}
            aria-label={`Zile pentru ${r.full}`}
            onBlur={(e) => {
              const n = Math.max(0, toNum(e.target.value))
              if (n !== pl.days) save({ days: n })
            }}
            className={inp}
          />
          <input
            key={`s${msIso(s0)}`}
            type="date"
            defaultValue={msIso(s0)}
            disabled={done}
            aria-label={`Data de start pentru ${r.full}`}
            onChange={(e) => {
              if (e.target.value && e.target.value !== msIso(s0)) save({ start: e.target.value, after: '' })
            }}
            className={`${inp} !px-1 !text-left max-sm:hidden`}
          />
        </div>
      </div>
      <div className="relative border-b border-line-1 bg-paper-1" style={{ width: TW }}>
        {bg}
        <div
          title={`${r.full}: ${fmtD(s0)} – ${fmtD(e0)}`}
          className={`absolute top-1/2 h-4 -translate-y-1/2 rounded-[7px] ${done ? 'bg-pos-fill opacity-50' : 'bg-ink-2'}`}
          style={{ left: (x.s - lo) * DW, width: Math.max(6, (x.e - x.s) * DW) }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-meta tabular-nums text-ink-3"
          style={{ left: (x.e - lo) * DW + 6 }}
        >
          {nr(pl.people)} oam · {nr(pl.days)} z
        </span>
      </div>
    </>
  )
}

// Fila „Hartă": schița fundațiilor de 110 kV, doar informativă (Alex, 16.12):
// bifele de aici nu schimbă trackerul. Apeși pe o fundație, îi schimbi numele
// și bifezi fazele. Trei puncte = armare, cofrare, piese; pătratul mare verde =
// talpa turnată; pătratul mic plin = cuzineții turnați.
import { useState } from 'react'
import { toast } from '../../../components/Toast'
import { saveMapItem, type MapItem } from '../../../data/fundatii'
import { areTalpa, fazaScurt, fazeT, tipOf, type Faza } from '../../../domain/fundatii'
import { errMsg, type TF } from './state'

export function FHarta({ t }: { t: TF }) {
  const { data, m } = t
  const H = m.cfg.harta
  const [selId, setSelId] = useState(H.fundatii[0]?.id ?? '')
  const sel = H.fundatii.find((f) => f.id === selId) ?? H.fundatii[0]
  const item = (id: string): MapItem => data.map.find((x) => x.item_id === id) ?? { item_id: id, name: null, done: [] }
  const are = (id: string, f: Faza) => item(id).done.includes(f)
  const nume = (id: string) => item(id).name || H.fundatii.find((f) => f.id === id)!.tip

  function poate(id: string, f: Faza): boolean {
    const tip = H.fundatii.find((x) => x.id === id)!.tip
    if (!areTalpa(m.cfg, tip)) return true
    if (f === 'cuzinet' && !are(id, 'cuzinet')) return are(id, 'talpa')
    if (f === 'talpa' && are(id, 'talpa')) return !are(id, 'cuzinet')
    return true
  }

  function save(next: MapItem) {
    const prev = data
    t.setData({ ...data, map: [...data.map.filter((x) => x.item_id !== next.item_id), next] })
    saveMapItem(data.tracker.id, next).catch((e) => {
      t.setData(prev)
      toast(`Nu s-a salvat: ${errMsg(e)}`)
    })
  }

  function toggle(f: Faza) {
    if (!sel || !poate(sel.id, f)) return
    const it = item(sel.id)
    save({ ...it, done: it.done.includes(f) ? it.done.filter((x) => x !== f) : [...it.done, f] })
  }

  if (!sel) return null
  const selTip = tipOf(m.cfg, sel.tip)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-card border border-line-2 bg-paper-0 p-4 shadow-e1">
        <NumeInput
          key={sel.id}
          value={nume(sel.id)}
          onSave={(v) => {
            const it = item(sel.id)
            if (v && v !== nume(sel.id)) save({ ...it, name: v })
          }}
        />
        <div className="flex flex-wrap gap-1.5">
          {fazeT(m.cfg, sel.tip).map((f) => {
            const on = are(sel.id, f)
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                disabled={!poate(sel.id, f)}
                onClick={() => toggle(f)}
                className={`h-10 rounded-btn border px-3 text-row font-semibold transition-colors duration-[120ms] ease-std disabled:cursor-not-allowed disabled:opacity-45 ${
                  on ? 'border-pos bg-pos-bg text-pos-pill' : 'border-line-2 bg-paper-0 text-ink-2 hover:bg-paper-1'
                }`}
              >
                {on ? '✓ ' : ''}
                {fazaScurt(selTip, f)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-card border border-line-2 bg-paper-0 p-3 shadow-e1">
        <svg viewBox={`0 0 ${H.w} ${H.h}`} className="block h-auto w-full min-w-[640px]" role="group" aria-label="Harta fundațiilor">
          {H.grupuri.map(([x, y, w, h], i) => (
            <rect key={i} x={x} y={y} width={w} height={h} rx={26} fill="none" stroke="var(--color-line-3)" strokeDasharray="6 5" />
          ))}
          {H.etichete.map(([x, y, s]) => (
            <text key={s} x={x} y={y} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--color-ink-3)">
              {s}
            </text>
          ))}
          {H.fundatii.map((fd) => {
            const lung = fd.forma === 'lung'
            const sus = lung ? fd.y - 104 : fd.y - 23
            const jos = lung ? fd.y + 104 : fd.y + 23
            const talpa = are(fd.id, 'talpa')
            const cuz = are(fd.id, 'cuzinet')
            const on = fd.id === sel.id
            const tFill = talpa ? 'var(--color-pos-bg)' : 'var(--color-paper-0)'
            const tStroke = on ? 'var(--color-accent)' : talpa ? 'var(--color-pos-fill)' : 'var(--color-line-3)'
            const cFill = cuz ? 'var(--color-pos-fill)' : 'var(--color-paper-0)'
            const cStroke = cuz ? 'var(--color-pos-fill)' : 'var(--color-ink-4)'
            return (
              <g
                key={fd.id}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={nume(fd.id)}
                onClick={() => setSelId(fd.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelId(fd.id)
                  }
                }}
                className="cursor-pointer outline-none"
              >
                {lung ? (
                  <>
                    <rect x={fd.x - 26} y={sus} width={52} height={208} rx={4} fill={tFill} stroke={tStroke} strokeWidth={on ? 3 : 1.5} />
                    <rect x={fd.x - 13} y={fd.y - 86} width={26} height={26} rx={2} fill={cFill} stroke={cStroke} strokeWidth={1.5} />
                    <rect x={fd.x - 13} y={fd.y + 60} width={26} height={26} rx={2} fill={cFill} stroke={cStroke} strokeWidth={1.5} />
                  </>
                ) : (
                  <>
                    <rect x={fd.x - 23} y={sus} width={46} height={46} rx={4} fill={tFill} stroke={tStroke} strokeWidth={on ? 3 : 1.5} />
                    <rect x={fd.x - 11} y={fd.y - 11} width={22} height={22} rx={2} fill={cFill} stroke={cStroke} strokeWidth={1.5} />
                  </>
                )}
                {(['armare', 'cofrare', 'piese'] as Faza[]).map((f, i) => (
                  <circle
                    key={f}
                    cx={fd.x - 10 + i * 10}
                    cy={sus - 8}
                    r={3.2}
                    fill={are(fd.id, f) ? 'var(--color-pos-fill)' : 'var(--color-paper-0)'}
                    stroke={are(fd.id, f) ? 'var(--color-pos-fill)' : 'var(--color-ink-4)'}
                  />
                ))}
                <text x={fd.x} y={jos + 15} textAnchor="middle" fontSize={12} fontWeight={on ? 700 : 500} fill="var(--color-ink-1)">
                  {nume(fd.id)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function NumeInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  return (
    <label className="flex w-44 flex-col gap-1 text-sub text-ink-3">
      Nume
      <input
        value={v}
        maxLength={30}
        autoComplete="off"
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={() => onSave(v.trim())}
        className="h-10 w-full rounded-btn border border-line-2 bg-paper-0 px-3 text-row text-ink-1 hover:border-line-3 focus:border-accent"
      />
    </label>
  )
}

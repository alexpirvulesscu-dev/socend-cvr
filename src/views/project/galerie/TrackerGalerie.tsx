// Trackerul „Galerie" (primul: reabilitarea galeriei de cabluri, CHE Vidraru, 0051).
// File: Sumar, Tracker (grila pe zile, pe lucrările ofertei), Hartă (scara pe
// secțiuni: cât e făcut și ce e gata pe fiecare) și Situații de lucrări (beneficiar și
// subcontractor, cu liste de prețuri diferite, măsurate separat).
import { useMemo, useState, type MouseEvent } from 'react'
import { Card, ErrorStrip, GhostButton, Modal, NeutralPill, Pill, PrimaryButton, SegmentedControl, Skeleton } from '../../../components/ui'
import { toast } from '../../../components/Toast'
import { useGalerie, type GalerieData } from '../../../data/galerie'
import { platite } from '../../../data/fundatii'
import {
  counted,
  isDone,
  isGridKey,
  lKey,
  mapTot,
  mq,
  mSt,
  over,
  progres,
  secDone,
  secs,
  secSt,
  secTasks,
  sitOf,
  type GSec,
  type GTask,
} from '../../../domain/galerie'
import { r2 } from '../../../domain/situatii'
import { listSt, tot } from '../../../domain/trackerV2'
import { DASH, num, pct, toNum } from '../../../lib/format'
import { Grila } from '../comun/Grila'
import { Situatii } from '../comun/Situatii'
import { FileRow, file, remTab, type JobExtras } from '../comun/JobFile'
import { useComplet } from '../../../lib/nivel'
import { DonutPct, FracPill, Tile, ToggleBtn, dt, nr } from '../tracker/bits'
import { H, W, buildMap } from './vidraruMap'
import { useTG, type TG } from './state'

type Fila = 'sumar' | 'tracker' | 'harta' | 'situatii' | 'remedieri'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function TrackerGalerie({ trackerId, hours, x }: { trackerId: string; hours: number | null; x: JobExtras }) {
  const { data, error, reload, setData } = useGalerie(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} hours={hours} x={x} />
}

function Ecran({ data, setData, hours, x }: { data: GalerieData; setData: (d: GalerieData) => void; x: JobExtras; hours: number | null }) {
  const t = useTG(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const cfg = data.tracker.config
  return (
    <div>
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {cfg.client && <NeutralPill>Beneficiar {cfg.client}</NeutralPill>}
          <NeutralPill>Subcontractor {cfg.sub}</NeutralPill>
          <NeutralPill>
            {t.ts.length} lucrări, {cfg.sectiuni} secțiuni
          </NeutralPill>
          <NeutralPill>Început {dt(cfg.start)}</NeutralPill>
        </div>
        <FileRow x={x}>
          <SegmentedControl
            value={fila}
            onChange={setFila}
            options={file<Fila>(x, [
              { value: 'sumar', label: 'Sumar' },
              { value: 'tracker', label: 'Tracker' },
              { value: 'harta', label: 'Hartă' },
              { value: 'situatii', label: 'Situații de lucrări', disabled: !cfg.sit },
              remTab(x),
            ])}
          />
        </FileRow>
      </div>
      {fila === 'remedieri' && x.remedieri}
      {fila === 'sumar' && (
        <div className="space-y-4">
          <Sumar t={t} hours={hours} />
          {x.oferte?.()}
        </div>
      )}
      {fila === 'tracker' && <GGrila t={t} />}
      {fila === 'harta' && <Harta t={t} />}
      {fila === 'situatii' && (
        <Situatii
          s={sitOf(cfg, t.v, platite(data.adit), data.mas, data.plati)}
          trackerId={data.tracker.id}
          today={t.today}
          setMas={(mas) => setData({ ...data, mas })}
          setPlati={(plati) => setData({ ...data, plati })}
        />
      )}
    </div>
  )
}

const capName = (t: TG, id: string) => {
  const c = t.data.tracker.config.caps.find((x) => x.id === id)
  return c ? `${c.id}. ${c.label}` : id
}

// ── Sumar ────────────────────────────────────────────────────────────────

function Sumar({ t, hours }: { t: TG; hours: number | null }) {
  const { v, ts } = t
  const complet = useComplet()
  const cfg = t.data.tracker.config
  const ss = secs(cfg)
  const p = progres(v, ts)
  const st = ss.map((s) => secSt(v, ts, s))
  const gata = st.filter((x) => x === 'done').length
  const lucru = st.filter((x) => x === 'ip').length
  const nOver = ts.filter((x) => over(v, x)).length
  const [hide, setHide] = useState(false)
  const shown = ss.filter((_, i) => !(hide && st[i] === 'done'))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Progres" value={pct(p.p)} bar={p.p} sub={`${p.d} din ${p.n} lucrări`} />
        <Tile label="Secțiuni complete" value={`${gata} / ${ss.length}`} bar={ss.length ? gata / ss.length : 0} sub={`în lucru ${lucru}`} />
        {complet && <Tile label="Ore lucrate" value={hours === null ? DASH : `${num(hours)} h`} />}
        <Tile label="Peste ofertă" value={nOver} sub={`din ${counted(ts).length} lucrări`} />
      </div>

      <Card title="Progres pe lucrări">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Lucrare</th>
                <th className={`${th} !text-right`}>Cantitate</th>
                <th className={`${th} !text-right`}>Executat</th>
                <th className={`${th} !text-right`}>Rămas</th>
                <th className={`${th} !text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {cfg.caps.flatMap((c) => {
                const l = ts.filter((x) => x.cap === c.id)
                if (!l.length) return []
                return [
                  <tr key={c.id}>
                    <td colSpan={5} className="border-t border-line-1 px-2.5 pb-1.5 pt-4 text-sub font-semibold uppercase tracking-[0.06em] text-ink-3">
                      {capName(t, c.id)}
                    </td>
                  </tr>,
                  ...l.map((x) => {
                    const e = tot(v, x.key)
                    const rest = r2(x.cant - e)
                    return (
                      <tr key={x.key}>
                        <td className={`${td} font-semibold text-ink-1`}>{x.label}</td>
                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink-2`}>{x.cant ? `${nr(x.cant)} ${x.um}` : DASH}</td>
                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink-2`}>{`${nr(e)} ${x.um}`}</td>
                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink-2`}>
                          {!x.cant ? DASH : rest < 0 ? <Pill tone="warn">{`+${nr(-rest)} ${x.um}`}</Pill> : `${nr(rest)} ${x.um}`}
                        </td>
                        <td className={`${td} text-right`}>
                          {x.cant ? <DonutPct p={e / x.cant} title={`${x.label}: ${pct(e / x.cant)}`} /> : <span className="text-ink-4">{DASH}</span>}
                        </td>
                      </tr>
                    )
                  }),
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Progres pe secțiuni"
        action={
          <ToggleBtn on={hide} onClick={() => setHide(!hide)}>
            {hide ? `Arată secțiunile terminate (${gata})` : 'Ascunde secțiunile terminate'}
          </ToggleBtn>
        }
      >
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Secțiune</th>
                <th className={`${th} !text-center`}>Lucrări gata</th>
                <th className={th}>Rămas</th>
                <th className={`${th} !text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const l = secTasks(ts, s)
                const d = secDone(v, ts, s)
                const rest = l.filter((x) => !mq(v, s, x).done)
                return (
                  <tr key={s.id}>
                    <td className={td}>
                      <span className="font-semibold text-ink-1">{s.name}</span>
                      {s.sub && <span className="block text-sub text-ink-3">{s.sub}</span>}
                    </td>
                    <td className={`${td} text-center`}>
                      <FracPill n={d} t={l.length} />
                    </td>
                    <td className={`${td} text-sub text-ink-3`}>
                      {!rest.length ? (
                        <span className="text-pos">gata</span>
                      ) : rest.length <= 3 ? (
                        rest.map((x) => x.label).join(' · ')
                      ) : (
                        `${rest.length} lucrări`
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      <DonutPct p={l.length ? d / l.length : 0} title={`${s.name}: ${d} din ${l.length}`} />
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

// ── Tracker (grila) ──────────────────────────────────────────────────────

function GGrila({ t }: { t: TG }) {
  const { data, v, ts } = t
  const cfg = data.tracker.config
  const p = progres(v, ts)
  const byKey = new Map(ts.map((x) => [x.key, x]))
  return (
    <Grila
      g={{
        start: cfg.start,
        today: t.today,
        cells: data.cells.filter((c) => isGridKey(c.row_key)),
        v,
        hint: 'Scrie un număr, de exemplu 2,5.',
        groups: cfg.caps.map((c) => {
          const l = ts.filter((x) => x.cap === c.id)
          const pc = progres(v, l)
          return {
            id: c.id,
            label: capName(t, c.id),
            title: capName(t, c.id),
            pct: pc.p,
            rows: cfg.linii
              .filter((x) => x.cap === c.id)
              .map((x) => ({
                key: lKey(x.id),
                label: x.label,
                um: x.um,
                cant: x.q,
                full: `${capName(t, c.id)} · ${x.label}`,
                qty: { id: x.id, value: x.q },
              })),
          }
        }),
        progress: { n: p.d, nt: p.n, unit: 'lucrări gata', p: p.p },
        rowDone: (key) => {
          const x = byKey.get(key)
          return !!x && isDone(v, x)
        },
        setCell: t.setCell,
        setQty: t.setQty,
        peste: true,
        aditIn: cfg.caps[cfg.caps.length - 1]?.id,
        adit: {
          trackerId: data.tracker.id,
          list: data.adit,
          set: (adit, cells) => t.setData({ ...data, adit, cells: cells ?? data.cells }),
        },
      }}
    />
  )
}

// ── Hartă ────────────────────────────────────────────────────────────────

const ZOOM = [1, 1.5, 2, 3, 4]
const LEG = [
  ['Gata', '#4CA574'],
  ['În lucru', '#E0A63B'],
  ['Neîncepută', '#FFFFFF'],
] as const

const say = (r: string | null) => {
  if (r) toast(r)
}

function Harta({ t }: { t: TG }) {
  const { data, v, ts } = t
  const cfg = data.tracker.config
  const ss = useMemo(() => secs(cfg), [cfg])
  const [cap, setCap] = useState<string | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [zoom, setZoom] = useState(0)

  const svg = useMemo(
    () =>
      buildMap(
        ss.map((s) => {
          const l = secTasks(ts, s, cap)
          return {
            id: s.id,
            name: s.name,
            st: listSt(l.map((x) => mSt(v, s, x))),
            dots: l.map((x) => ({ label: x.label, st: mSt(v, s, x) })),
            note: data.notes.some((n) => n.segment_code === s.id),
          }
        }),
        sel,
      ),
    [ss, ts, v, cap, sel, data.notes],
  )

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const g = (e.target as Element).closest('[data-sec]')
    if (g) setSel(g.getAttribute('data-sec'))
  }

  const s = ss.find((x) => x.id === sel)
  const cmp = ts.filter((x) => x.unde !== null)
  return (
    <div className="space-y-4">
      <Card title="Galeria pe secțiuni">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <ToggleBtn on={cap === null} onClick={() => setCap(null)}>
            Stare generală
          </ToggleBtn>
          {cfg.caps
            .filter((c) => c.short)
            .map((c) => (
              <ToggleBtn key={c.id} on={cap === c.id} onClick={() => setCap(c.id)}>
                {c.short}
              </ToggleBtn>
            ))}
          <span className="ml-auto flex items-center gap-1.5">
            <GhostButton onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} title="Micșorează">
              −
            </GhostButton>
            <span className="w-11 text-center text-sub tabular-nums text-ink-3">{Math.round(ZOOM[zoom] * 100)}%</span>
            <GhostButton onClick={() => setZoom(Math.min(ZOOM.length - 1, zoom + 1))} disabled={zoom === ZOOM.length - 1} title="Mărește">
              +
            </GhostButton>
          </span>
        </div>
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sub text-ink-3">
          {LEG.map(([l, c]) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-line-3" style={{ background: c }} />
              {l}
            </span>
          ))}
        </div>
        <div className="overflow-auto rounded-btn border border-line-1 bg-paper-1" style={{ maxHeight: '75vh' }}>
          <div onClick={onClick} className="[&_.hit]:cursor-pointer" style={{ width: `${ZOOM[zoom] * 100}%`, minWidth: zoom ? 900 : undefined }}>
            <svg viewBox={`0 10 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Harta galeriei" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
        </div>
      </Card>

      <Card title="Total pe hartă față de tracker">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Lucrare</th>
                <th className={`${th} !text-right`}>Tracker</th>
                <th className={`${th} !text-right`}>Hartă</th>
                <th className={`${th} !text-right`}>Diferență</th>
              </tr>
            </thead>
            <tbody>
              {cfg.caps.flatMap((c) => {
                const l = cmp.filter((x) => x.cap === c.id)
                if (!l.length) return []
                return [
                  <tr key={c.id}>
                    <td colSpan={4} className="border-t border-line-1 px-2.5 pb-1.5 pt-4 text-sub font-semibold uppercase tracking-[0.06em] text-ink-3">
                      {capName(t, c.id)}
                    </td>
                  </tr>,
                  ...l.map((x) => {
                    const a = tot(v, x.key)
                    const b = mapTot(v, x, ss)
                    const d = r2(a - b)
                    return (
                      <tr key={x.key}>
                        <td className={`${td} font-semibold text-ink-1`}>{x.label}</td>
                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink-2`}>{`${nr(a)} ${x.um}`}</td>
                        <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink-2`}>{`${nr(b)} ${x.um}`}</td>
                        <td className={`${td} text-right`}>
                          {Math.abs(d) < 1e-6 ? <Pill tone="pos">0</Pill> : <Pill tone="warn">{`${d > 0 ? '+' : '−'}${nr(Math.abs(d))} ${x.um}`}</Pill>}
                        </td>
                      </tr>
                    )
                  }),
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {s && <SecPanel t={t} s={s} onClose={() => setSel(null)} />}
    </div>
  )
}

function SecPanel({ t, s, onClose }: { t: TG; s: GSec; onClose: () => void }) {
  const { v, ts } = t
  const l = secTasks(ts, s)
  const notes = t.data.notes.filter((n) => n.segment_code === s.id).reverse()
  const [nou, setNou] = useState('')
  const [armed, setArmed] = useState<string | null>(null)
  return (
    <Modal title={s.name} onClose={onClose}>
      <p className="-mt-2 mb-3 text-row text-ink-3">
        {s.sub ? `${s.sub} · ` : ''}
        {secDone(v, ts, s)} din {l.length} lucrări gata
      </p>
      <ul className="divide-y divide-line-1">
        {l.map((x) => (
          <SecRow key={x.key} t={t} s={s} x={x} />
        ))}
      </ul>
      <p className="mt-5 text-sub font-semibold text-ink-2">Comentarii</p>
      <form
        className="mt-1.5 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!nou.trim()) return
          const r = await t.addNote(s.id, nou)
          say(r)
          if (!r) setNou('')
        }}
      >
        <input
          value={nou}
          onChange={(e) => setNou(e.target.value)}
          maxLength={400}
          placeholder="Comentariu nou"
          aria-label="Comentariu nou"
          className="min-w-0 flex-1 rounded-btn border border-line-3 bg-paper-0 px-3 py-2 text-row text-ink-1"
        />
        <PrimaryButton type="submit" disabled={!nou.trim()}>
          Adaugă
        </PrimaryButton>
      </form>
      {notes.length > 0 && (
        <ul className="mt-2 divide-y divide-line-1">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sub text-ink-4">{dt(n.note_date)}</p>
                <p className="text-row text-ink-1">{n.body}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (armed !== n.id) return setArmed(n.id)
                  setArmed(null)
                  say(await t.delNote(n.id))
                }}
                className={`shrink-0 rounded-btn px-2 py-1 text-sub font-semibold ${armed === n.id ? 'bg-neg text-paper-0' : 'text-ink-4 hover:text-neg-pill'}`}
              >
                {armed === n.id ? 'Sigur?' : 'Șterge'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function SecRow({ t, s, x }: { t: TG; s: GSec; x: GTask }) {
  const c = mq(t.v, s, x)
  const [val, setVal] = useState(c.q ? String(c.q).replace('.', ',') : '')
  async function commit() {
    const raw = val.trim()
    const n = raw === '' ? 0 : toNum(raw)
    if (!(n >= 0) || !Number.isFinite(n)) {
      setVal(c.q ? String(c.q).replace('.', ',') : '')
      return toast('Scrie un număr, de exemplu 12,5.')
    }
    if (r2(n) === c.q) return
    say(await t.setMq(s, x, n))
  }
  return (
    <li className="flex items-center gap-3 py-2">
      <p className="min-w-0 flex-1 text-row font-semibold text-ink-1">{x.label}</p>
      <input
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        inputMode="decimal"
        aria-label={`${x.label}, executat pe secțiune`}
        className="w-16 shrink-0 rounded-btn border border-line-3 bg-paper-0 px-2 py-1.5 text-right text-row tabular-nums text-ink-1"
      />
      <span className="w-7 shrink-0 text-sub text-ink-3">{x.um}</span>
      <span className="w-[76px] shrink-0 [&>button]:w-full">
        <ToggleBtn on={!!c.done} onClick={async () => say(await t.setGata(s, x, !c.done))}>
          {c.done ? '✓ Gata' : 'Gata'}
        </ToggleBtn>
      </span>
    </li>
  )
}

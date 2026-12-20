// Trackerul „Zone" (primul: PT2 + PT3, Termoficare București). File: Sumar,
// Tracker (grila pe zile: 1 în ziua în care lucrarea s-a terminat), Hartă
// (desenul traseului, click pe o zonă sau pe un tronson) și Situații (gri
// până primește prețuri). Datele: 0046.
import { useMemo, useState, type MouseEvent } from 'react'
import { Card, ErrorStrip, GhostButton, Modal, NeutralPill, PrimaryButton, SegmentedControl, Skeleton } from '../../../components/ui'
import { FileRow, file, remTab, type JobExtras } from '../comun/JobFile'
import { useComplet } from '../../../lib/nivel'
import { toast } from '../../../components/Toast'
import { useZone, type ZoneData } from '../../../data/zone'
import { tot } from '../../../domain/trackerV2'
import {
  areaItems,
  doneDay,
  isDone,
  itemSt,
  listSt,
  meas,
  progres,
  provCode,
  zKey,
  zones,
  type ZItem,
} from '../../../domain/zone'
import { DASH, num, pct } from '../../../lib/format'
import { Grila } from '../comun/Grila'
import { DonutPct, FracPill, Tile, ToggleBtn, dt } from '../tracker/bits'
import { AREAS, H, SEGS, ST_LABEL, W, buildMap, segDesc } from './pt3Map'
import { useTZ, type TZ } from './state'

type Fila = 'sumar' | 'tracker' | 'harta' | 'situatii' | 'remedieri'

const th = 'px-2.5 py-2 text-left text-th font-semibold uppercase tracking-[0.06em] text-ink-3 whitespace-nowrap'
const td = 'border-t border-line-1 px-2.5 py-2.5 align-middle'

export function TrackerZone({ trackerId, hours, x, sub }: { trackerId: string; hours: number | null; x: JobExtras; sub?: string | null }) {
  const { data, error, reload, setData } = useZone(trackerId)
  if (error) return <ErrorStrip message={`Nu am putut încărca trackerul: ${error}`} onRetry={() => void reload()} />
  if (!data) return <Skeleton className="h-64 w-full" />
  return <Ecran data={data} setData={setData} hours={hours} x={x} sub={sub ?? null} />
}

function Ecran({ data, setData, hours, x, sub }: { data: ZoneData; setData: (d: ZoneData) => void; x: JobExtras; hours: number | null; sub: string | null }) {
  const t = useTZ(data, setData)
  const [fila, setFila] = useState<Fila>('sumar')
  const cfg = data.tracker.config
  const zs = zones(cfg, data.items)
  return (
    <div>
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <NeutralPill>{cfg.titlu}</NeutralPill>
          <NeutralPill>
            {data.items.length} lucrări, {zs.length} zone
          </NeutralPill>
          <NeutralPill>Început {dt(cfg.start)}</NeutralPill>
          {sub && <NeutralPill>Subcontractor {sub}</NeutralPill>}
        </div>
        <FileRow x={x}>
          <SegmentedControl
            value={fila}
            onChange={setFila}
            options={file<Fila>(x, [
              { value: 'sumar', label: 'Sumar' },
              { value: 'tracker', label: 'Tracker' },
              { value: 'harta', label: 'Hartă', disabled: !cfg.harta },
              { value: 'situatii', label: 'Situații de lucrări', disabled: true },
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
      {fila === 'tracker' && <ZGrila t={t} />}
      {fila === 'harta' && <Harta t={t} />}
    </div>
  )
}

const nameOf = (t: TZ, id: string) =>
  t.data.tracker.config.zone.find((z) => z.id === id)?.name ?? AREAS.find((a) => a.id === id)?.name ?? id

// ── Sumar ────────────────────────────────────────────────────────────────

function Sumar({ t, hours }: { t: TZ; hours: number | null }) {
  const { data, v } = t
  const complet = useComplet()
  const p = progres(v, data.items)
  const zs = zones(data.tracker.config, data.items)
  const gata = zs.filter((x) => listSt(v, x.l) === 'done').length
  const lucru = zs.filter((x) => listSt(v, x.l) === 'prog').length
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Progres" value={pct(p.p)} bar={p.p} sub={`${p.d} din ${p.n} lucrări`} />
        <Tile label="Zone complete" value={`${gata} / ${zs.length}`} bar={zs.length ? gata / zs.length : 0} sub={`în lucru ${lucru}`} />
        {complet && <Tile label="Ore lucrate" value={hours === null ? DASH : `${num(hours)} h`} />}
        <Tile label="Lucrări rămase" value={p.n - p.d} />
      </div>
      <Card title="Progres pe zone">
        <div className="-mx-2.5 overflow-x-auto">
          <table className="w-full text-row">
            <thead>
              <tr>
                <th className={th}>Zonă</th>
                <th className={`${th} !text-center`}>Gata</th>
                <th className={th}>Rămâne</th>
                <th className={`${th} !text-right`}>Progres</th>
              </tr>
            </thead>
            <tbody>
              {zs.map(({ z, l }) => {
                const d = l.filter((i) => isDone(v, i.code)).length
                const rest = l.filter((i) => !isDone(v, i.code))
                return (
                  <tr key={z.id}>
                    <td className={`${td} font-semibold text-ink-1`}>{z.name}</td>
                    <td className={`${td} text-center`}>
                      <FracPill n={d} t={l.length} />
                    </td>
                    <td className={`${td} text-sub text-ink-3`}>
                      {rest.length ? (
                        rest.slice(0, 5).map((i) => i.name).join(' · ') + (rest.length > 5 ? ` și încă ${rest.length - 5}` : '')
                      ) : (
                        <span className="text-pos">gata</span>
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      <DonutPct p={l.length ? d / l.length : 0} title={`${z.name}: ${d} din ${l.length}`} />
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

function ZGrila({ t }: { t: TZ }) {
  const { data, v } = t
  const p = progres(v, data.items)
  return (
    <Grila
      g={{
        start: data.tracker.config.start,
        today: t.today,
        cells: data.cells,
        v,
        hint: 'Scrie 1 în ziua în care lucrarea s-a terminat.',
        groups: zones(data.tracker.config, data.items).map(({ z, l }) => {
          const d = l.filter((i) => isDone(v, i.code)).length
          return {
            id: z.id,
            label: z.name,
            um: 'buc',
            cant: l.length,
            exec: d,
            pct: l.length ? d / l.length : 0,
            ant: l.filter((i) => doneDay(v, i.code) === null).length,
            rows: l.map((i) => ({
              key: zKey(i.code),
              label: i.name,
              det: i.extra ? 'suplimentar' : undefined,
              um: 'buc',
              cant: 1,
              full: `${z.name} · ${i.name}`,
              removable: true,
            })),
          }
        }),
        progress: { n: p.d, nt: p.n, unit: 'lucrări gata' },
        rowDone: (key) => tot(v, key) > 0,
        setCell: t.setCell,
        addItem: (area, name) => t.add(area, name),
        removeRow: async (key) => {
          const it = data.items.find((i) => zKey(i.code) === key)
          return it ? t.del(it) : null
        },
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

const ZOOM = [1, 1.5, 2, 3]

function Harta({ t }: { t: TZ }) {
  const { data, v } = t
  const [selArea, setSelArea] = useState<string | null>(null)
  const [selSeg, setSelSeg] = useState<string | null>(null)
  const [cote, setCote] = useState(true)
  const [provOnly, setProvOnly] = useState(false)
  const [zoom, setZoom] = useState(0)
  const byCode = useMemo(() => new Map(data.items.map((i) => [i.code, i])), [data.items])

  const svg = useMemo(
    () =>
      buildMap({
        area: (id) => {
          const l = areaItems(data.items, id)
          const d = l.filter((i) => isDone(v, i.code)).length
          return {
            name: nameOf(t, id),
            st: listSt(v, l),
            dots: l.map((i) => itemSt(v, i)),
            pct: l.length ? d / l.length : 0,
            note: data.notes.some((n) => n.segment_code === id),
          }
        },
        prov: (seg) => {
          const it = byCode.get(provCode(seg))
          return it ? itemSt(v, it) : 'none'
        },
        meas: (seg) => meas(v, seg),
        selArea,
        selSeg,
        cote,
        provOnly,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, v, selArea, selSeg, cote, provOnly, byCode],
  )

  function onClick(e: MouseEvent<HTMLDivElement>) {
    const g = (e.target as Element).closest('[data-area],[data-seg]')
    if (!g) return
    const a = g.getAttribute('data-area')
    const s = g.getAttribute('data-seg')
    setSelArea(a)
    setSelSeg(a ? null : s)
  }

  return (
    <div className="space-y-4">
      <Card title="Traseu">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <ToggleBtn on={cote} onClick={() => setCote(!cote)}>
            Cote
          </ToggleBtn>
          <ToggleBtn on={provOnly} onClick={() => setProvOnly(!provOnly)}>
            Provizorat
          </ToggleBtn>
          <span className="ml-auto flex gap-1.5">
            <GhostButton onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} title="Micșorează">
              −
            </GhostButton>
            <GhostButton onClick={() => setZoom(Math.min(ZOOM.length - 1, zoom + 1))} disabled={zoom === ZOOM.length - 1} title="Mărește">
              +
            </GhostButton>
          </span>
        </div>
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sub text-ink-3">
          {(['todo', 'prog', 'done'] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: { todo: '#D6D4CB', prog: '#D97757', done: '#1A8F4F' }[s] }} />
              {ST_LABEL[s]}
            </span>
          ))}
        </div>
        <div className="overflow-auto rounded-btn border border-line-1 bg-paper-1" style={{ maxHeight: '75vh' }}>
          <div
            onClick={onClick}
            className="[&_.hit]:cursor-pointer"
            style={{ width: `${ZOOM[zoom] * 100}%`, minWidth: zoom ? 900 : undefined }}
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Harta traseului" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
        </div>
      </Card>
      {selArea && <ZonaPanel t={t} area={selArea} onClose={() => setSelArea(null)} />}
      {selSeg && <TronsonPanel t={t} seg={selSeg} onClose={() => setSelSeg(null)} />}
    </div>
  )
}

/** Mesajul de eroare din scriere, ca toast; null = a mers. */
const say = (r: string | null) => {
  if (r) toast(r)
}

function ZonaPanel({ t, area, onClose }: { t: TZ; area: string; onClose: () => void }) {
  const { data, v } = t
  const l = areaItems(data.items, area)
  const note = [...data.notes].reverse().find((n) => n.segment_code === area)
  const [nou, setNou] = useState('')
  const [nota, setNota] = useState(note?.body ?? '')
  const [armed, setArmed] = useState<string | null>(null)
  const d = l.filter((i) => isDone(v, i.code)).length
  return (
    <Modal title={nameOf(t, area)} onClose={onClose}>
      <p className="-mt-2 mb-3 text-row text-ink-3">
        {d} din {l.length} lucrări gata
      </p>
      <ul className="divide-y divide-line-1">
        {l.map((i) => (
          <Lucrare key={i.id} t={t} i={i} armed={armed === i.id} arm={() => setArmed(armed === i.id ? null : i.id)} />
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!nou.trim()) return
          say(await t.add(area, nou.trim()))
          setNou('')
        }}
      >
        <input
          value={nou}
          onChange={(e) => setNou(e.target.value)}
          placeholder="Lucrare nouă"
          aria-label="Lucrare nouă"
          className="min-w-0 flex-1 rounded-btn border border-line-3 bg-paper-0 px-3 py-2 text-row text-ink-1"
        />
        <PrimaryButton type="submit" disabled={!nou.trim()}>
          Adaugă
        </PrimaryButton>
      </form>
      <label className="mt-5 block text-sub font-semibold text-ink-2">
        Notă
        <textarea
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          rows={3}
          className="mt-1 block w-full rounded-btn border border-line-3 bg-paper-0 px-3 py-2 text-row font-normal text-ink-1"
        />
      </label>
      {note && <p className="mt-1 text-sub text-ink-4">din {dt(note.note_date)}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <GhostButton onClick={onClose}>Închide</GhostButton>
        <PrimaryButton
          disabled={nota.trim() === (note?.body ?? '')}
          onClick={async () => {
            const r = await t.saveNote(area, nota)
            say(r)
            if (!r) toast('Nota s-a salvat.')
          }}
        >
          Salvează nota
        </PrimaryButton>
      </div>
    </Modal>
  )
}

function Lucrare({ t, i, armed, arm }: { t: TZ; i: ZItem; armed: boolean; arm: () => void }) {
  const done = isDone(t.v, i.code)
  const day = doneDay(t.v, i.code)
  return (
    <li className="flex items-center gap-3 py-2.5">
      <input
        type="checkbox"
        checked={done}
        onChange={async () => say(await t.setDone(i, !done))}
        aria-label={`${i.name} gata`}
        className="h-4 w-4 shrink-0 accent-[#58A834]"
      />
      <div className="min-w-0 flex-1">
        <p className={`text-row font-semibold ${done ? 'text-ink-3 line-through' : 'text-ink-1'}`}>{i.name}</p>
        <p className="text-sub text-ink-4">
          {done ? (day ? `gata din ${dt(day)}` : 'executat anterior') : itemSt(t.v, i) === 'prog' ? 'în lucru' : 'neînceput'}
        </p>
      </div>
      <label className="flex shrink-0 items-center gap-1.5 text-sub text-ink-3">
        <input type="checkbox" checked={i.extra} onChange={async () => say(await t.setExtra(i, !i.extra))} className="h-3.5 w-3.5 accent-[#115468]" />
        suplimentar
      </label>
      <button
        type="button"
        onClick={async () => {
          if (!armed) return arm()
          arm()
          say(await t.del(i))
        }}
        className={`shrink-0 rounded-btn px-2 py-1 text-sub font-semibold ${armed ? 'bg-neg text-paper-0' : 'text-ink-4 hover:text-neg-pill'}`}
        aria-label={`Șterge ${i.name}`}
      >
        {armed ? 'Sigur?' : '✕'}
      </button>
    </li>
  )
}

function TronsonPanel({ t, seg, onClose }: { t: TZ; seg: string; onClose: () => void }) {
  const g = SEGS.find((x) => x.id === seg)
  const it = t.data.items.find((x) => x.code === provCode(seg))
  const st = it ? itemSt(t.v, it) : 'none'
  const m = meas(t.v, seg)
  const [len, setLen] = useState(m === null ? '' : String(m).replace('.', ','))
  const desc = g ? segDesc(g, (id) => nameOf(t, id)) : ''
  return (
    <Modal title={`Tronson ${seg}`} onClose={onClose}>
      <p className="-mt-2 mb-4 text-row text-ink-3">
        {desc}
        {g?.note ? ` · ${g.note}` : ''}
      </p>
      {it && (
        <div className="mb-5">
          <p className="mb-2 text-sub font-semibold text-ink-2">Provizorat</p>
          <SegmentedControl
            value={st === 'none' ? 'todo' : st}
            onChange={async (x) => say(await t.setStatus(it, x === 'done' ? 'done' : x === 'prog' ? 'ip' : 'ns'))}
            options={[
              { value: 'todo', label: 'Neînceput' },
              { value: 'prog', label: 'În lucru' },
              { value: 'done', label: 'Finalizat' },
            ]}
          />
        </div>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const s = len.trim().replace(',', '.')
          const n = s === '' ? null : Number(s)
          if (n !== null && !(n > 0)) return toast('Scrie lungimea în metri, de exemplu 12,5.')
          const r = await t.setMeas(seg, n)
          say(r)
          if (!r) toast('Lungimea s-a salvat.')
        }}
      >
        <label className="flex-1 text-sub font-semibold text-ink-2">
          Lungime (m)
          <input
            value={len}
            onChange={(e) => setLen(e.target.value)}
            inputMode="decimal"
            className="mt-1 block w-full rounded-btn border border-line-3 bg-paper-0 px-3 py-2 text-row font-normal tabular-nums text-ink-1"
          />
        </label>
        <PrimaryButton type="submit">Salvează</PrimaryButton>
      </form>
    </Modal>
  )
}

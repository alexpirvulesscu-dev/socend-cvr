// Piese mici folosite de mai multe file ale trackerului v2.
import type { ReactNode } from 'react'
import { color } from '../../../design/tokens'
import { Pill, ProgressBar, type Tone } from '../../../components/ui'
import { DASH, lei, num, pct } from '../../../lib/format'
import type { OreJob } from '../../../domain/labour'
import type { Stare } from '../../../domain/tracker'

export const STARE_TONE: Record<Stare, Tone> = { done: 'pos', ip: 'warn', ns: 'neutral' }

/** 12,5 · 34 · 0,25 — fără zecimale inutile */
export const nr = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
export const ml1 = (n: number) => `${num(n, 1)} ml`
export const m1 = (n: number) => `${num(n, 1)} m`
/** Lungimea secțiunii; „? m" la cea nemăsurată. */
export const lenM = (n: number) => (Number(n) > 0 ? m1(Number(n)) : '? m')
/** „08.12.2026" */
export const dt = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

export function pctTone(p: number): Tone {
  return p >= 1 - 1e-9 ? 'pos' : p > 0 ? 'warn' : 'neutral'
}

export function PctPill({ p }: { p: number }) {
  return <Pill tone={pctTone(p)}>{pct(p)}</Pill>
}

export function FracPill({ n, t }: { n: number; t: number }) {
  return <Pill tone={n >= t ? 'pos' : n > 0 ? 'warn' : 'neutral'}>{`${n} / ${t}`}</Pill>
}

export function Donut({ p, size = 30, sw = 5, title }: { p: number; size?: number; sw?: number; title: string }) {
  const v = Math.max(0, Math.min(1, p))
  const r = (size - sw) / 2
  const c = 2 * Math.PI * r
  const m = size / 2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title} className="shrink-0">
      <title>{title}</title>
      <circle cx={m} cy={m} r={r} fill="none" stroke={color.track} strokeWidth={sw} />
      <circle
        cx={m}
        cy={m}
        r={r}
        fill="none"
        stroke={color.posFill}
        strokeWidth={sw}
        strokeDasharray={`${(v * c).toFixed(2)} ${c.toFixed(2)}`}
        transform={`rotate(-90 ${m} ${m})`}
      />
    </svg>
  )
}

/** Donut + procent, aliniat la dreapta într-o celulă de tabel. */
export function DonutPct({ p, title }: { p: number; title: string }) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <Donut p={p} title={title} />
      <span className="min-w-[46px] text-right tabular-nums">{pct(p)}</span>
    </span>
  )
}

export function Tile({ label, value, bar, sub }: { label: string; value: ReactNode; bar?: number; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line-2 bg-paper-0 p-5 shadow-e1">
      <p className="text-sub font-medium text-ink-3">{label}</p>
      <p className="text-stat font-bold tracking-[-0.02em] tabular-nums text-ink-1">{value}</p>
      {bar !== undefined && <ProgressBar donePct={bar} tone="pos" className="mt-1" />}
      {sub && <p className="text-sub tabular-nums text-ink-3">{sub}</p>}
    </div>
  )
}

/** Orele jobului din Pontaj: lucrate / planificate, orele rămase pe proiect fără job și costul manoperei. */
export function OreTile({ o }: { o: OreJob | null }) {
  if (!o) return <Tile label="Ore lucrate" value={DASH} />
  const sub = [o.cost !== null ? `${lei(o.cost)} manoperă` : null, o.faraJob > 0 ? `${num(o.faraJob)} h pe proiect, fără job` : null].filter(Boolean).join(' · ')
  return <Tile label="Ore lucrate" value={o.plan > 0 ? `${num(o.ore)} / ${num(o.plan)} h` : `${num(o.ore)} h`} sub={sub || undefined} />
}

/** Butonul-comutator „Ascunde … / Arată … (N)". */
export function ToggleBtn({
  on,
  onClick,
  disabled,
  children,
}: {
  on: boolean
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`rounded-btn border px-3 py-1.5 text-row font-semibold transition-colors duration-[120ms] ease-std disabled:cursor-not-allowed disabled:opacity-45 ${
        on ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line-2 bg-paper-0 text-ink-2 hover:bg-paper-1'
      }`}
    >
      {children}
    </button>
  )
}

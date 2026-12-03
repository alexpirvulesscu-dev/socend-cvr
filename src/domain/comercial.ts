// Comercial (0035): registrul contractelor cu partenerii.
// Logică pură: etichete, gruparea pe partener, căutarea, numele de fișier sigur.

export type PartnerKind = 'client' | 'subcontractor'
export type DocType = 'contract' | 'act_aditional' | 'nda'
export type Signed = 'nesemnat' | 'semnat'
export type Stage = 'in_curs' | 'incheiat'

export interface Partner {
  id: string
  name: string
  kind: PartnerKind
}

export interface ContractDoc {
  id: string
  partner_id: string
  parent_id: string | null
  doc_type: DocType
  number: string | null
  title: string | null
  doc_date: string | null
  /** perioada contractului (0036) */
  start_date: string | null
  end_date: string | null
  signed: Signed
  stage: Stage
  job_ids: string[]
  notes: string | null
  file_path: string | null
  file_name: string | null
}

export const KIND_LABEL: Record<PartnerKind, string> = {
  client: 'Client',
  subcontractor: 'Subcontractor',
}
export const DOC_LABEL: Record<DocType, string> = {
  contract: 'Contract',
  act_aditional: 'Act adițional',
  nda: 'NDA',
}
export const SIGNED_LABEL: Record<Signed, string> = { nesemnat: 'Nesemnat', semnat: 'Semnat' }
export const STAGE_LABEL: Record<Stage, string> = { in_curs: 'În curs', incheiat: 'Încheiat' }

/** Un rând de tabel: documentul și, pentru actele adiționale, adâncimea 1. */
export interface DocRow {
  doc: ContractDoc
  child: boolean
}

export interface PartnerGroup {
  partner: Partner
  rows: DocRow[]
  unsigned: number
}

const byName = (a: Partner, b: Partner) => a.name.localeCompare(b.name, 'ro', { sensitivity: 'base' })

/** Documentele fără dată la final; în rest, în ordinea datei. */
function byDate(a: ContractDoc, b: ContractDoc): number {
  if (a.doc_date === b.doc_date) return 0
  if (!a.doc_date) return 1
  if (!b.doc_date) return -1
  return a.doc_date < b.doc_date ? -1 : 1
}

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Caută în numele partenerului, număr, denumire și note (fără diacritice). */
export function matchesSearch(p: Partner, d: ContractDoc, q: string): boolean {
  const needle = norm(q.trim())
  if (!needle) return true
  return [p.name, d.number, d.title, d.notes, DOC_LABEL[d.doc_type]].some((s) => s && norm(s).includes(needle))
}

/**
 * Partenerii în ordine alfabetică, fiecare cu documentele lui: contractele și
 * NDA-urile după dată, iar sub fiecare contract actele lui adiționale.
 * Un act adițional fără contract (sau al cărui contract e filtrat) stă la nivelul de sus.
 * Cu un filtru activ, partenerii fără niciun document potrivit dispar.
 */
export function groupByPartner(
  partners: Partner[],
  docs: ContractDoc[],
  opts: { kind?: PartnerKind | 'toti'; q?: string } = {}
): PartnerGroup[] {
  const kind = opts.kind ?? 'toti'
  const q = opts.q ?? ''
  const filtering = q.trim() !== ''
  const out: PartnerGroup[] = []

  for (const partner of [...partners].sort(byName)) {
    if (kind !== 'toti' && partner.kind !== kind) continue
    const mine = docs.filter((d) => d.partner_id === partner.id && matchesSearch(partner, d, q)).sort(byDate)
    if (filtering && mine.length === 0) continue

    const ids = new Set(mine.map((d) => d.id))
    const top = mine.filter((d) => !(d.doc_type === 'act_aditional' && d.parent_id && ids.has(d.parent_id)))
    const rows: DocRow[] = []
    for (const d of top) {
      rows.push({ doc: d, child: false })
      for (const c of mine.filter((x) => x.doc_type === 'act_aditional' && x.parent_id === d.id)) {
        rows.push({ doc: c, child: true })
      }
    }
    out.push({ partner, rows, unsigned: mine.filter((d) => d.signed === 'nesemnat').length })
  }
  return out
}

/** Numele unui document în tabel: „Contract nr. 12/2026 · Lucrări CHE". */
export function docName(d: ContractDoc): string {
  const nr = d.number?.trim() ? ` nr. ${d.number.trim()}` : ''
  const t = d.title?.trim() ? ` · ${d.title.trim()}` : ''
  return `${DOC_LABEL[d.doc_type]}${nr}${t}`
}

/**
 * Cheia din storage nu acceptă orice caracter: păstrăm litere fără diacritice,
 * cifre, punct, cratimă și liniuță jos. Extensia rămâne.
 */
export function safeFileName(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
  return clean || 'document'
}

// ── Perioada și avertizarea (0036) ───────────────────────────────────────

export interface PeriodAlert {
  tone: 'neg' | 'warn'
  text: string
  detail: string
}

const DAY = 86_400_000
/** „5 zile", „28 de zile", „101 zile": în română, „de" vine după 20–99 și sutele rotunde */
export function zileRo(n: number): string {
  const r = n % 100
  return `${n} ${n >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}zile`
}
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
const roDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Sfârșitul care contează: al contractului sau, dacă un act adițional SEMNAT
 * are o dată de sfârșit mai târzie, al actului (actul prelungește contractul).
 */
export function effectiveEnd(d: ContractDoc, all: ContractDoc[]): string | null {
  let end = d.end_date
  for (const a of all) {
    if (a.parent_id !== d.id || a.doc_type !== 'act_aditional' || a.signed !== 'semnat' || !a.end_date) continue
    if (!end || a.end_date > end) end = a.end_date
  }
  return end
}

/**
 * Avertizarea pentru un contract sau NDA (nu pentru actele adiționale: ele
 * prelungesc contractul). Fără avertizare dacă stadiul e „Încheiat" sau nu
 * există dată de sfârșit.
 *  - a expirat → roșu „Expirat"
 *  - expiră în cel mult 30 de zile → galben „Expiră în N zile"
 */
export function periodAlert(d: ContractDoc, all: ContractDoc[], today: string): PeriodAlert | null {
  if (d.doc_type === 'act_aditional' || d.stage === 'incheiat') return null
  const end = effectiveEnd(d, all)
  if (!end) return null
  if (end < today) {
    return { tone: 'neg', text: 'Expirat', detail: `Contractul s-a terminat pe ${roDate(end)}. Dacă lucrarea continuă, e nevoie de un act adițional.` }
  }
  const left = days(today, end)
  if (left <= 30) {
    return { tone: 'warn', text: left === 0 ? 'Expiră azi' : left === 1 ? 'Expiră mâine' : `Expiră în ${zileRo(left)}`, detail: `Contractul se termină pe ${roDate(end)}.` }
  }
  return null
}

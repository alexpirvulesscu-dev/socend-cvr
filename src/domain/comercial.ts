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

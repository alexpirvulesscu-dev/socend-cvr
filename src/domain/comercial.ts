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
  /** proiectul CVR (0038); gol = contract-cadru sau fără proiect */
  project_id: string | null
  doc_type: DocType
  number: string | null
  title: string | null
  doc_date: string | null
  /** perioada contractului (0036) */
  start_date: string | null
  end_date: string | null
  /** termenul de execuție, în zile de la predarea șantierului (0037) */
  termen_zile: number | null
  predare_date: string | null
  signed: Signed
  stage: Stage
  job_ids: string[]
  /** valoarea contractului, lei fără TVA (0059) */
  valoare: number | null
  /** garanția de bună execuție, în procente; gol la un act adițional = cea din contract (0059) */
  garantie_pct: number | null
  notes: string | null
  file_path: string | null
  file_name: string | null
  /** fișierele semnate (0037); file_path / file_name nu se mai folosesc */
  files: StoredFile[]
}

export interface StoredFile {
  path: string
  name: string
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
  if (a.start_date === b.start_date) return 0
  if (!a.start_date) return 1
  if (!b.start_date) return -1
  return a.start_date < b.start_date ? -1 : 1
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

/** „2026-10-03" + 30 → „2026-11-02". Calcul pe UTC, fără surprize de oră de vară. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Ce iese din termenul de execuție, pentru un contract. */
export interface Execution {
  /** ultima zi în care se poate preda șantierul ca termenul să încapă în contract */
  latestHandover: string | null
  /** predare + termen, dacă știm predarea */
  finish: string | null
  /** lucrarea se termină după sfârșitul contractului */
  outside: boolean
}

export function execution(d: Pick<ContractDoc, 'termen_zile' | 'predare_date'>, end: string | null): Execution {
  const t = d.termen_zile
  const latestHandover = end && t ? addDays(end, -t) : null
  const finish = d.predare_date && t ? addDays(d.predare_date, t) : null
  return { latestHandover, finish, outside: !!(finish && end && finish > end) }
}

/**
 * Avertizarea pentru un contract sau NDA (nu pentru actele adiționale: ele
 * prelungesc contractul). Nimic dacă stadiul e „Încheiat" sau lipsește sfârșitul.
 *  - sfârșitul a trecut → roșu „Expirat"
 *  - predare + termen trece de sfârșit → roșu „Depășește contractul"
 *  - șantierul nu e predat și termenul nu mai încape → roșu „Timp insuficient"
 *  - mai sunt cel mult 30 de zile până la sfârșit → galben „Expiră în N zile"
 */
export function periodAlert(d: ContractDoc, all: ContractDoc[], today: string): PeriodAlert | null {
  if (d.doc_type === 'act_aditional' || d.stage === 'incheiat') return null
  const end = effectiveEnd(d, all)
  if (!end) return null
  if (end < today) {
    return { tone: 'neg', text: 'Expirat', detail: `Contractul s-a terminat pe ${roDate(end)}. Dacă lucrarea continuă, e nevoie de un act adițional.` }
  }
  const ex = execution(d, end)
  if (ex.outside && ex.finish) {
    return {
      tone: 'neg',
      text: 'Depășește contractul',
      detail: `Predare ${roDate(d.predare_date!)} + ${zileRo(d.termen_zile!)} = ${roDate(ex.finish)}, după sfârșitul contractului (${roDate(end)}). E nevoie de un act adițional.`,
    }
  }
  if (!d.predare_date && ex.latestHandover && ex.latestHandover < today) {
    return {
      tone: 'neg',
      text: 'Timp insuficient',
      detail: `Șantierul trebuia predat până pe ${roDate(ex.latestHandover)} pentru ca cele ${zileRo(d.termen_zile!)} să încapă până la ${roDate(end)}.`,
    }
  }
  const left = days(today, end)
  if (left <= 30) {
    return { tone: 'warn', text: left === 0 ? 'Expiră azi' : left === 1 ? 'Expiră mâine' : `Expiră în ${zileRo(left)}`, detail: `Contractul se termină pe ${roDate(end)}.` }
  }
  return null
}

// ── Ce duce un contract în „Situații de lucrări" (0059) ───────────────────

export interface ProiectComercial {
  id: string
  jobs: { id: string; subcontractor?: string | null }[]
}

/** Garanția și numărul de contract care ajung pe un job, pe o parte. */
export interface Tinta {
  jobId: string
  party: 'client' | 'sub'
  /** null = contractul nu spune nimic despre garanție; cea din Situații rămâne */
  pct: number | null
  /** doar la subcontractor: textul de pe situația tipărită */
  numar: string | null
}

const acelasi = (a?: string | null, b?: string | null) => !!a && !!b && norm(a.trim()) === norm(b.trim())

/**
 * Joburile pe care se aplică un document și ce le duce.
 * Joburile alese pe document au întâietate. Fără joburi alese: la client toate
 * joburile proiectului, la subcontractor cele pe care e trecut el.
 * Actul adițional fără garanție o ia pe cea din contractul lui.
 */
export function tinte(
  doc: Pick<ContractDoc, 'partner_id' | 'parent_id' | 'project_id' | 'doc_type' | 'number' | 'job_ids' | 'garantie_pct'>,
  docs: Pick<ContractDoc, 'id' | 'number' | 'garantie_pct'>[],
  partners: Partner[],
  projects: ProiectComercial[]
): Tinta[] {
  if (doc.doc_type === 'nda' || !doc.project_id) return []
  const partner = partners.find((p) => p.id === doc.partner_id)
  const proiect = projects.find((p) => p.id === doc.project_id)
  if (!partner || !proiect) return []
  const baza = doc.parent_id ? docs.find((d) => d.id === doc.parent_id) : undefined
  const party = partner.kind === 'client' ? 'client' : 'sub'
  const alese = new Set(doc.job_ids)
  const jobs = alese.size
    ? proiect.jobs.filter((j) => alese.has(j.id))
    : party === 'client'
      ? proiect.jobs
      : proiect.jobs.filter((j) => acelasi(j.subcontractor, partner.name))
  const pct = doc.garantie_pct ?? baza?.garantie_pct ?? null
  const nr = (baza ?? doc).number?.trim() || null
  return jobs.map((j) => ({ jobId: j.id, party, pct, numar: party === 'sub' && nr ? `Contract nr. ${nr}` : null }))
}

/** După salvarea unui document: țintele lui, apoi ale actelor lui adiționale (actul are întâietate). */
export function tinteDupaSalvare(id: string, docs: ContractDoc[], partners: Partner[], projects: ProiectComercial[]): Tinta[] {
  const doc = docs.find((d) => d.id === id)
  if (!doc) return []
  const out = new Map<string, Tinta>()
  for (const d of [doc, ...docs.filter((x) => x.parent_id === id)])
    for (const t of tinte(d, docs, partners, projects)) out.set(`${t.jobId}|${t.party}`, t)
  return [...out.values()]
}

/** Numele scurt al unui document, pentru pastila de pe pagina proiectului. */
export function docScurt(d: Pick<ContractDoc, 'doc_type' | 'number'>): string {
  return d.number?.trim() ? `${DOC_LABEL[d.doc_type]} ${d.number.trim()}` : DOC_LABEL[d.doc_type]
}

/** Partenerul cu acest nume, fără diacritice și fără majuscule. */
export function gasestePartener(partners: Partner[], nume: string, kind: PartnerKind): Partner | undefined {
  return partners.find((p) => p.kind === kind && acelasi(p.name, nume))
}

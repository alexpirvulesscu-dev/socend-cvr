// Tipurile comune ale trackerelor pe traseu (configul din cvr_trackers și
// secțiunile din cvr_tracker_segments). Regulile trackerului v2 sunt în trackerV2.ts.

export type Stare = 'ns' | 'ip' | 'done'

export const STARE_LABEL: Record<Stare, string> = {
  ns: 'Neînceput',
  ip: 'În lucru',
  done: 'Finalizat',
}

export interface TrackerType {
  id: string
  label: string
  short: string
  color: string
}

export interface TrackerStage {
  id: string
  label: string
  unit?: string
  group?: string
}

export interface TrackerConfig {
  unit?: string
  types: TrackerType[]
  groups?: { id: string; label: string }[]
  /** lucrările de pe secțiuni */
  stages: TrackerStage[]
  stagesByType: Record<string, string[]>
  /** ziua din care pornește grila (v2) */
  start?: string
}

export interface Segment {
  code: string
  from_pt: string
  to_pt: string
  part: number
  parts: number
  length_m: number
  kind: string
  sort_order: number
  note?: string | null
}

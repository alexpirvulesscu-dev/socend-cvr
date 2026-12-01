// „Altele" — locul unic pentru privirile rare peste TOATE proiectele.
// Ce urmează (planificarea pe două săptămâni) și Clienți (lucrările fiecărui
// client). Nu sunt în meniul principal pentru că nu le deschizi zilnic, dar
// nici nu se pierd: stau aici, una lângă alta.
import { useState } from 'react'
import type { ProjectWithKpis } from '../data/projects'
import { SegmentedControl } from '../components/ui'
import { PageHeader } from '../components/Shell'
import type { Selection } from '../lib/selection'
import { LookaheadView } from './Lookahead'
import { ClientiView } from './Clienti'

type Fila = 'urmeaza' | 'clienti'

export function AlteleView({
  projects,
  trackerKeys,
  onOpen,
  clientId,
  setClientId,
}: {
  projects: ProjectWithKpis[]
  /** „projectId" sau „projectId/jobId" pentru lucrările care au tracker */
  trackerKeys: Set<string>
  /** al doilea argument spune că proiectul s-a deschis din Clienți */
  onOpen: (sel: Selection, fromClients?: boolean) => void
  /** clientul deschis (ținut în App, ca „Înapoi" din proiect să revină aici) */
  clientId: string | null
  setClientId: (id: string | null) => void
}) {
  // dacă vii înapoi dintr-un proiect deschis din Clienți, aterizezi pe Clienți
  const [fila, setFila] = useState<Fila>(clientId ? 'clienti' : 'urmeaza')

  return (
    <div className="mx-auto max-w-[1800px] px-5 py-6 md:px-8">
      <PageHeader title="Altele" subtitle="Privirile peste toate proiectele, la un loc." />

      <div className="mb-5 overflow-x-auto">
        <SegmentedControl
          value={fila}
          onChange={(f: Fila) => {
            if (f === 'urmeaza') setClientId(null)
            setFila(f)
          }}
          options={[
            { value: 'urmeaza', label: 'Ce urmează' },
            { value: 'clienti', label: 'Clienți' },
          ]}
        />
      </div>

      {fila === 'urmeaza' && <LookaheadView projects={projects} onOpen={onOpen} embedded />}

      {fila === 'clienti' && (
        <ClientiView
          projects={projects}
          trackerKeys={trackerKeys}
          onOpen={(s) => onOpen(s, true)}
          openId={clientId}
          setOpenId={setClientId}
          embedded
        />
      )}
    </div>
  )
}

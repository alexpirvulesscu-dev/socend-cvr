import { useEffect, useState } from 'react'
import { useProjectTree } from './data/projects'
import { useVariations } from './data/variations'
import { poateEdita, useAuth, useNivel, signOut } from './lib/auth'
import { NivelCtx, setNivel } from './lib/nivel'
import { ProiecteExecutie } from './views/ProiecteExecutie'
import { clientiFolositi } from './lib/clienti'
import { resolveSelection, type Selection } from './lib/selection'
import { Sidebar, type Nav } from './components/Shell'
import { ErrorStrip, Skeleton, StatCardSkeleton } from './components/ui'
import { ProjectsView } from './views/Projects'
import { useTrackerList } from './data/tracker'
import { ProjectPageView } from './views/ProjectPage'
import { ConfigurareView } from './views/Configurare'
import { StyleguideView } from './views/Styleguide'
import { LoginView, ParolaNouaView } from './views/Login'
import { SugestiiView } from './views/Sugestii'
import { ComercialView } from './views/Comercial'
import { SituatiiView } from './views/situatii/Situatii'
import { useComercialAccess } from './data/comercial'
import { Toasts } from './components/Toast'

// Biroul are o singură intrare în bara laterală (Proiecte), plus „Comercial"
// pentru cine are acces, becul „Sugestii" jos și două ecrane fără intrare
// proprie în meniu: wizardul de proiect nou și ghidul de stil (#styleguide).
// Navigarea rămâne prin stare, fără router.
type Screen = Nav | 'config'

/** Scheletul de încărcare: aceeași formă ca pagina care urmează, fără cifre false. */
function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1500px] px-8 py-6">
      <Skeleton className="h-8 w-52" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <Skeleton className="mt-4 h-64 w-full" />
    </div>
  )
}

/** Aplicația de birou (admin, finance). */
function OfficeApp({ email }: { email: string }) {
  const [screen, setScreen] = useState<Screen>('proiecte')
  const [navTick, setNavTick] = useState(0)
  // un job deschis în „Situații de lucrări" direct din trackerul lui
  const [sitStart, setSitStart] = useState<{ projectId: string; jobId: string } | null>(null)
  // documentele unui proiect, deschise în Comercial de pe pagina lui
  const [comStart, setComStart] = useState<{ projectId: string } | null>(null)
  const [sel, setSel] = useState<Selection>({})
  const { projects, loading, error, refetch, patchEntity } = useProjectTree()
  const { variations } = useVariations()
  const trackers = useTrackerList()
  // fila Comercial: doar pentru lista de acces; baza de date refuză oricum pe ceilalți
  const comercial = useComercialAccess() === true

  // Ghidul de stil nu are loc în meniu: se deschide cu #styleguide în adresă.
  useEffect(() => {
    function sync() {
      if (window.location.hash === '#styleguide') setScreen('styleguide')
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  // ecranele fără intrare în meniu se raportează la secțiunea din care vin
  const navActive: Nav = screen === 'config' ? 'proiecte' : screen

  const shell = (content: React.ReactNode) => (
    <>
      <Sidebar
        active={navActive}
        onNav={(n) => {
          setNavTick((t) => t + 1)
          setSitStart(null)
          setComStart(null)
          if (n === 'proiecte') setSel({})
          setScreen(n)
        }}
        email={email}
        comercial={comercial}
      />
      <main className="pt-14 md:pl-[212px] md:pt-0">{content}</main>
    </>
  )

  // Ecranul global de încărcare apare DOAR la prima citire; refetch-urile de
  // fundal (ex. după închiderea zilei) nu demontează ecranul curent.
  if (loading && projects.length === 0) return shell(<PageSkeleton />)
  if (error) {
    return shell(
      <div className="mx-auto max-w-[1500px] px-8 py-6">
        <ErrorStrip message={`Nu am putut încărca proiectele: ${error}`} onRetry={refetch} />
      </div>
    )
  }

  // selecția „reparată": dacă o entitate a dispărut, urcăm la strămoșul viu
  const resolved = resolveSelection(projects, sel)
  const project = resolved.projectId ? projects.find((p) => p.id === resolved.projectId) : undefined
  const effScreen: Screen = screen

  function openInProject(s: Selection) {
    setSel(s)
    setScreen('proiecte')
  }

  return shell(
    <>
      {effScreen === 'proiecte' &&
        (project ? (
          <ProjectPageView
            key={project.id}
            p={project}
            sel={resolved}
            onSelect={setSel}
            onBack={() => setSel({})}
            patchEntity={patchEntity}
            onJobAdded={(jobId) => {
              refetch()
              setSel({ projectId: project.id, jobId })
            }}
            trackers={trackers}
            canEdit={poateEdita(email)}
            clienti={clientiFolositi(projects.map((x) => x.client))}
            onSituatii={(jobId) => {
              setSitStart({ projectId: project.id, jobId })
              setNavTick((t) => t + 1)
              setScreen('situatii')
            }}
            onComercial={
              comercial
                ? () => {
                    setComStart({ projectId: project.id })
                    setNavTick((t) => t + 1)
                    setScreen('comercial')
                  }
                : undefined
            }
          />
        ) : (
          <ProjectsView
            projects={projects}
            variations={variations}
            onOpen={(s) => openInProject(s)}
            trackerJobs={new Set(trackers.flatMap((t) => (t.job_id ? [t.job_id] : [])))}
            onNew={() => setScreen('config')}
            patchEntity={patchEntity}
          />
        ))}

      {effScreen === 'situatii' && (
        <SituatiiView key={navTick} projects={projects} start={sitStart} onTracker={(projectId, jobId) => openInProject({ projectId, jobId })} />
      )}
      {effScreen === 'sugestii' && <SugestiiView />}
      {effScreen === 'comercial' && comercial && (
        <ComercialView key={navTick} projects={projects} start={comStart} onProject={(projectId) => openInProject({ projectId })} />
      )}
      {effScreen === 'styleguide' && <StyleguideView onBack={() => setScreen('proiecte')} />}
      {effScreen === 'config' && (
        <ConfigurareView
          onDone={(projectId) => {
            refetch()
            setSel({ projectId })
            setScreen('proiecte')
          }}
          onCancel={() => setScreen('proiecte')}
        />
      )}
    </>
  )
}

/** Aplicația nivelului Execuție: proiectele și trackerele lor, doar de văzut. */
function ExecutieApp({ email }: { email: string }) {
  const [sel, setSel] = useState<Selection>({})
  const { projects, loading, error, refetch, patchEntity } = useProjectTree()
  const trackers = useTrackerList()

  const shell = (content: React.ReactNode) => (
    <>
      <Sidebar active="proiecte" onNav={() => setSel({})} email={email} executie />
      <main className="pt-14 md:pl-[212px] md:pt-0">{content}</main>
    </>
  )
  if (loading && projects.length === 0) return shell(<PageSkeleton />)
  if (error) {
    return shell(
      <div className="mx-auto max-w-[1500px] px-8 py-6">
        <ErrorStrip message={`Nu am putut încărca proiectele: ${error}`} onRetry={refetch} />
      </div>
    )
  }
  const resolved = resolveSelection(projects, sel)
  const project = resolved.projectId ? projects.find((p) => p.id === resolved.projectId) : undefined
  return shell(
    project ? (
      <ProjectPageView
        key={project.id}
        p={project}
        sel={resolved}
        onSelect={setSel}
        onBack={() => setSel({})}
        patchEntity={patchEntity}
        onJobAdded={() => undefined}
        trackers={trackers}
      />
    ) : (
      <ProiecteExecutie
        projects={projects}
        trackerJobs={new Set(trackers.flatMap((t) => (t.job_id ? [t.job_id] : [])))}
        onOpen={setSel}
      />
    )
  )
}

function App() {
  const { session, role, loading, recovery, gataRecovery } = useAuth()
  const birou = role === 'admin' || role === 'finance'
  // biroul își știe nivelul din rol; ceilalți îl află din bază (lista de acces)
  const nivel = useNivel(birou ? null : session)

  if (loading || (session && !birou && nivel === null)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-4 h-40 w-full" />
      </div>
    )
  }
  if (!session) {
    return <LoginView />
  }
  if (recovery) {
    return <ParolaNouaView onDone={gataRecovery} />
  }

  const email = session.user.email ?? ''
  if (birou) {
    setNivel('complet')
    return (
      <>
        <OfficeApp email={email} />
        <Toasts />
      </>
    )
  }
  if (nivel === 'executie') {
    setNivel('executie')
    return (
      <NivelCtx.Provider value="executie">
        <ExecutieApp email={email} />
        <Toasts />
      </NivelCtx.Provider>
    )
  }
  // Utilizator autentificat dar fără loc în CVR. Aici ajunge și rolul „site":
  // raportarea de pe șantier a fost scoasă din aplicație (8 dec. 2026).
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-card font-semibold">Contul tău nu are încă un rol în Socend Operations.</p>
      <p className="text-row text-ink-3">Cere administratorului să îți atribuie unul.</p>
      <button
        onClick={() => void signOut()}
        className="rounded-btn border border-line-3 bg-paper-0 px-5 py-2.5 text-row font-semibold text-ink-2 hover:bg-paper-1"
      >
        Ieși din cont
      </button>
    </div>
  )
}

export default App

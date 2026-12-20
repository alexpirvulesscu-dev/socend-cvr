// Cutia în care tragi fișiere sau un dosar întreg (cu subdosare).
// Un click pe cutie deschide alegerea obișnuită de fișiere.
// Fișierele care nu sunt de tipul acceptat sau sunt prea mari sunt sărite, cu mesaj.
import { useRef, useState, type DragEvent } from 'react'

const MAX = 25 * 1024 * 1024

/** Ce fișiere primește cutia: documente semnate (implicit) sau oferte. */
const FEL = {
  documente: {
    types: ['application/pdf', 'image/jpeg', 'image/png'],
    ext: /\.(pdf|jpe?g|png)$/i,
    accept: 'application/pdf,image/jpeg,image/png',
    text: 'PDF, JPG, PNG',
  },
  oferte: {
    types: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/vnd.ms-excel.sheet.macroEnabled.12',
    ],
    ext: /\.(xlsx|xlsm|xls|pdf)$/i,
    accept: '.xlsx,.xlsm,.xls,.pdf',
    text: 'Excel sau PDF',
  },
} as const

/** Citește toate fișierele dintr-un dosar tras în cutie, cu tot cu subdosare. */
async function readEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((res) => (entry as FileSystemFileEntry).file((f) => res([f]), () => res([])))
  }
  if (!entry.isDirectory) return []
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const all: FileSystemEntry[] = []
  // readEntries dă rezultatele pe bucăți: citim până vine o listă goală
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res) => reader.readEntries(res, () => res([])))
    if (batch.length === 0) break
    all.push(...batch)
  }
  return (await Promise.all(all.map(readEntry))).flat()
}

export function DropZone({
  onFiles,
  onSkipped,
  fel = 'documente',
}: {
  onFiles: (f: File[]) => void
  onSkipped: (names: string[]) => void
  fel?: keyof typeof FEL
}) {
  const F = FEL[fel]
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function accept(files: File[]) {
    const good = files.filter((f) => ((F.types as readonly string[]).includes(f.type) || F.ext.test(f.name)) && f.size <= MAX)
    const bad = files.filter((f) => !good.includes(f) && !f.name.startsWith('.'))
    if (good.length) onFiles(good)
    if (bad.length) onSkipped(bad.map((f) => f.name))
  }

  async function drop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    // intrările trebuie luate ACUM: după primul await, browserul golește lista
    const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x)
    if (entries.length) accept((await Promise.all(entries.map(readEntry))).flat())
    else accept([...e.dataTransfer.files])
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => void drop(e)}
      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed px-4 py-7 text-center transition-colors duration-[120ms] ease-std ${
        over ? 'border-accent bg-accent-soft' : 'border-line-3 bg-paper-1 hover:border-accent'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7 text-ink-3" aria-hidden>
        <path d="M12 16V4M7 9l5-5 5 5" />
        <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </svg>
      <p className="text-row font-semibold text-ink-1">Trage aici fișierele sau dosarul întreg</p>
      <p className="text-sub text-ink-3">sau apasă pentru a alege · {F.text}, până la 25 MB fiecare</p>
      <input
        ref={input}
        type="file"
        multiple
        accept={F.accept}
        className="hidden"
        onChange={(e) => {
          accept([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
    </div>
  )
}

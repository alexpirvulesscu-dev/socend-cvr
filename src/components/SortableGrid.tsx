// Grilă de carduri pe care le muți cu degetul sau cu mouse-ul, ca aplicațiile
// pe iPhone: ții apăsat (pe telefon) sau tragi (cu mouse-ul), cardul vine după
// tine, celelalte îi fac loc, iar la ridicare ordinea nouă se salvează.
// Fără bibliotecă: doar evenimente de pointer.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const HOLD_MS = 350 // cât ții apăsat pe telefon până pornește mutarea
const SLOP_PX = 8 // mișcarea care anulează apăsarea lungă (e un scroll)
const MOUSE_PX = 6 // cât tragi cu mouse-ul până pornește mutarea

type Drag = {
  id: string
  from: number
  to: number
  dx: number
  dy: number
  slots: DOMRect[]
}

/** Mută elementul de pe poziția `from` pe poziția `to`. */
function arrayMove<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice()
  const [x] = out.splice(from, 1)
  out.splice(to, 0, x)
  return out
}

/** Poziția celui mai apropiat loc de punctul (x, y). */
function nearestSlot(slots: DOMRect[], x: number, y: number): number {
  let best = 0
  let bestD = Infinity
  slots.forEach((r, i) => {
    const d = (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

export function SortableGrid<T>({
  items,
  getId,
  render,
  onReorder,
  disabled = false,
  className = '',
}: {
  items: T[]
  getId: (item: T) => string
  render: (item: T, dragging: boolean) => ReactNode
  /** id-urile în ordinea nouă, după ce ai lăsat cardul jos */
  onReorder: (ids: string[]) => void
  disabled?: boolean
  className?: string
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const refs = useRef(new Map<string, HTMLDivElement>())
  const pending = useRef<{
    id: string
    x: number
    y: number
    touch: boolean
    timer?: number
  } | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const justDropped = useRef(false)
  dragRef.current = drag

  const ids = items.map(getId)
  const order = drag ? arrayMove(ids, drag.from, drag.to) : ids
  const byId = new Map(items.map((it) => [getId(it), it]))

  function start(id: string) {
    const p = pending.current
    if (!p) return
    // locurile din grilă, în ordinea de acum; cardul tras sare între ele
    const slots = ids.map((x) => refs.current.get(x)!.getBoundingClientRect())
    const from = ids.indexOf(id)
    setDrag({ id, from, to: from, dx: 0, dy: 0, slots })
    if (p.touch && 'vibrate' in navigator) navigator.vibrate?.(10)
  }

  function cancelPending() {
    if (pending.current?.timer) window.clearTimeout(pending.current.timer)
    pending.current = null
  }

  useEffect(() => {
    function move(e: PointerEvent) {
      const p = pending.current
      if (!p) return
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      const d = dragRef.current
      if (!d) {
        const dist = Math.hypot(dx, dy)
        if (p.touch && dist > SLOP_PX) cancelPending()
        else if (!p.touch && dist > MOUSE_PX) start(p.id)
        return
      }
      const r = d.slots[d.from]
      const to = nearestSlot(d.slots, r.left + r.width / 2 + dx, r.top + r.height / 2 + dy)
      setDrag({ ...d, dx, dy, to })
    }
    function up() {
      const d = dragRef.current
      cancelPending()
      if (!d) return
      setDrag(null)
      justDropped.current = true
      window.setTimeout(() => (justDropped.current = false), 0)
      if (d.to !== d.from) onReorder(arrayMove(ids, d.from, d.to))
    }
    // pe telefon, cât muți un card, pagina nu face scroll
    function touchMove(e: TouchEvent) {
      if (dragRef.current) e.preventDefault()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('touchmove', touchMove, { passive: false })
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('touchmove', touchMove)
    }
  })

  return (
    <div className={className}>
      {order.map((id, slot) => {
        const it = byId.get(id)
        if (it === undefined) return null
        const dragging = drag?.id === id
        let style: React.CSSProperties | undefined
        if (drag && dragging) {
          // sub deget: locul de pornire + cât ai mișcat, față de locul unde stă acum
          const a = drag.slots[drag.from]
          const b = drag.slots[slot]
          style = {
            transform: `translate(${a.left - b.left + drag.dx}px, ${a.top - b.top + drag.dy}px) scale(1.03)`,
            zIndex: 20,
            position: 'relative',
          }
        }
        return (
          <div
            key={id}
            ref={(el) => {
              if (el) refs.current.set(id, el)
              else refs.current.delete(id)
            }}
            style={style}
            className={`select-none [-webkit-touch-callout:none] ${
              dragging ? 'cursor-grabbing drop-shadow-xl' : ''
            }`}
            onPointerDown={(e) => {
              if (disabled || e.button !== 0) return
              const touch = e.pointerType !== 'mouse'
              pending.current = { id, x: e.clientX, y: e.clientY, touch }
              if (touch) pending.current.timer = window.setTimeout(() => start(id), HOLD_MS)
            }}
            onClickCapture={(e) => {
              // după o mutare, ridicarea degetului nu deschide proiectul
              if (justDropped.current) {
                e.stopPropagation()
                e.preventDefault()
              }
            }}
            onContextMenu={(e) => {
              if (pending.current || drag) e.preventDefault()
            }}
          >
            {render(it, dragging)}
          </div>
        )
      })}
    </div>
  )
}

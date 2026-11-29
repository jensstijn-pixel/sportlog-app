import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/** Paneel dat van onderen opschuift (iOS-sheet). Sluiten: links-knop, de waas, Escape of omlaag vegen
 *  op de greep/kop. Kinderen kunnen het paneel zelf sluiten met `useSluit()` (na Bewaar bijvoorbeeld),
 *  dan schuift het eerst weg en roept daarna `onDicht` aan. */

const SluitCtx = createContext<() => void>(() => {})
export const useSluit = () => useContext(SluitCtx)

const stil = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Sheet({
  titel, links = 'Sluit', rechts, rechtsUit, opRechts, vol, onDicht, children,
}: {
  titel: string
  links?: string
  rechts?: string
  rechtsUit?: boolean
  /** Krijgt `sluit` mee, zodat bewaren en wegschuiven in één handeling kan. */
  opRechts?: (sluit: () => void) => void
  vol?: boolean
  onDicht: () => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const paneel = useRef<HTMLElement>(null)
  const weg = useRef(false)

  useEffect(() => {
    const r = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(r)
  }, [])

  const sluit = useCallback(() => {
    if (weg.current) return
    weg.current = true
    if (paneel.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    setOpen(false)
    if (paneel.current) paneel.current.style.transform = ''
    setTimeout(onDicht, stil() ? 160 : 380)
  }, [onDicht])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && sluit()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [sluit])

  // Omlaag vegen op de greep of de kop; een snelle veeg is genoeg.
  const sleep = useRef<{ y0: number; t0: number; dy: number } | null>(null)
  const sleepHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button') || !paneel.current) return
      sleep.current = { y0: e.clientY, t0: performance.now(), dy: 0 }
      paneel.current.classList.add('sleep')
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!sleep.current || !paneel.current) return
      sleep.current.dy = Math.max(0, e.clientY - sleep.current.y0)
      paneel.current.style.transform = `translateY(${sleep.current.dy}px)`
    },
    onPointerUp: () => {
      const s = sleep.current
      if (!s || !paneel.current) return
      sleep.current = null
      paneel.current.classList.remove('sleep')
      const snel = s.dy / Math.max(1, performance.now() - s.t0) > 0.4
      if (s.dy > 120 || (snel && s.dy > 24)) sluit()
      else paneel.current.style.transform = ''
    },
  }

  return (
    <SluitCtx.Provider value={sluit}>
      <div className={`b-dim ${open ? 'open' : ''}`} onClick={sluit} />
      <section ref={paneel} className={`b-sheet ${open ? 'open' : ''} ${vol ? 'vol' : ''}`} role="dialog" aria-modal="true" aria-label={titel}>
        <div className="b-greep" {...sleepHandlers} onPointerCancel={sleepHandlers.onPointerUp}><i /></div>
        <div className="b-sheetkop" {...sleepHandlers} onPointerCancel={sleepHandlers.onPointerUp}>
          <button type="button" onClick={sluit}>{links}</button>
          <h3>{titel}</h3>
          {rechts ? (
            <button type="button" className="vet" disabled={rechtsUit} onClick={() => opRechts?.(sluit)}>{rechts}</button>
          ) : <span className="leeg" />}
        </div>
        <div className="b-sheetinhoud">{children}</div>
      </section>
    </SluitCtx.Provider>
  )
}

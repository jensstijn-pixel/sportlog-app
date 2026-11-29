import { useLayoutEffect, useRef } from 'react'
import type { Taak } from '../types'

export const VINK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

const DREMPEL = 96
const stil = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Eén taak. Open taken veeg je naar rechts weg om ze af te vinken (de rij volgt je vinger;
 *  voorbij de drempel of met een snelle veeg is hij af). Op het rondje tikken werkt altijd.
 *  `onTik` is wat een tik op de rest van de rij doet (opties openen); zonder `onTik` vinkt de rij af. */
export function TaakRij({
  taak, sub, onAf, onTik,
}: {
  taak: Taak
  sub?: string | null
  onAf: (klaar: boolean) => void
  onTik?: () => void
}) {
  const rij = useRef<HTMLDivElement>(null)
  const knop = useRef<HTMLDivElement>(null)
  const veeg = useRef<{ x0: number; y0: number; t0: number; dx: number; actief: boolean; over: boolean; id: number } | null>(null)
  const netGeveegd = useRef(false)

  // Na afvinken of terugzetten hergebruikt React deze rij: de sporen van het vegen eraf.
  useLayoutEffect(() => {
    rij.current?.classList.remove('over', 'sleept', 'weg')
    if (rij.current) rij.current.style.height = ''
    if (knop.current) knop.current.style.transform = ''
  }, [taak.klaar])

  function weg() {
    const r = rij.current, k = knop.current
    if (!r || !k) return onAf(true)
    r.classList.add('over')
    if (stil()) return onAf(true)
    k.style.transform = 'translateX(105%)'
    setTimeout(() => {
      r.style.height = `${r.offsetHeight}px`
      r.getBoundingClientRect()
      r.classList.add('weg')
      setTimeout(() => onAf(true), 230)
    }, 200)
  }

  const handlers = taak.klaar ? {} : {
    onPointerDown: (e: React.PointerEvent) => {
      if (veeg.current) return
      veeg.current = { x0: e.clientX, y0: e.clientY, t0: performance.now(), dx: 0, actief: false, over: false, id: e.pointerId }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const v = veeg.current
      if (!v || e.pointerId !== v.id || !knop.current || !rij.current) return
      const dx = e.clientX - v.x0, dy = e.clientY - v.y0
      if (!v.actief) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { veeg.current = null; return }
        if (Math.abs(dx) < 8) return
        v.actief = true
        knop.current.classList.add('sleep')
        rij.current.classList.add('sleept')
        try { knop.current.setPointerCapture(e.pointerId) } catch { /* oudere browsers */ }
      }
      v.dx = dx > 0 ? dx : dx * 0.15 // naar links alleen met weerstand
      knop.current.style.transform = `translateX(${v.dx}px)`
      const over = v.dx > DREMPEL
      if (over !== v.over) { v.over = over; rij.current.classList.toggle('over', over); if (over) navigator.vibrate?.(6) }
    },
    onPointerUp: (e: React.PointerEvent) => einde(e, true),
    onPointerCancel: (e: React.PointerEvent) => einde(e, false),
  }
  function einde(e: React.PointerEvent, los: boolean) {
    const v = veeg.current
    if (!v || e.pointerId !== v.id) return
    veeg.current = null
    if (!v.actief || !knop.current || !rij.current) return
    netGeveegd.current = true
    setTimeout(() => { netGeveegd.current = false }, 80)
    knop.current.classList.remove('sleep')
    const snel = v.dx / Math.max(1, performance.now() - v.t0) > 0.5
    if (los && (v.dx > DREMPEL || (snel && v.dx > 30))) weg()
    else { knop.current.style.transform = ''; rij.current.classList.remove('over', 'sleept') }
  }

  return (
    <div ref={rij} className="b-veegrij">
      {!taak.klaar && <span className="onder" aria-hidden="true">{VINK}</span>}
      <div ref={knop} className="b-taak" data-klaar={taak.klaar} {...handlers}
        onClick={() => { if (!netGeveegd.current) (onTik ?? (() => onAf(!taak.klaar)))() }}>
        <button type="button" className="b-vak" aria-label={taak.klaar ? 'Weer open zetten' : 'Afvinken'}
          onClick={(e) => { e.stopPropagation(); if (!netGeveegd.current) onAf(!taak.klaar) }}>{VINK}</button>
        <span className="t"><span>{taak.tekst}</span>{sub && <small>{sub}</small>}</span>
      </div>
    </div>
  )
}

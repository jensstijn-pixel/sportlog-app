import { useRef, useState, type KeyboardEvent } from 'react'
import type { Gewicht, Herstel, Schermtijd, Weegschaal } from '../types'
import { SCHERMTIJD_APPS, WEEGSCHALEN } from '../types'
import { isoDatum, nuISO, parseISO, vandaagISO } from '../lib/datum'
import { Sheet } from './Sheet'

/** Ochtend invullen: Oura, gewicht en schermtijd van gisteren in één paneel.
 *  Velden staan voorgevuld als die dag al iets heeft; anders staat je vorige waarde er grijs in.
 *  Alleen onderdelen die je aanraakt worden bewaard, leegmaken wist niets (zelfde regels als het oude paneel). */

const dagErvoor = (iso: string, n = 1) => { const d = parseISO(iso); d.setDate(d.getDate() - n); return isoDatum(d) }
const getal = (t: string) => { const s = t.replace(',', '.').trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? n : null }
const tekst = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
const uur = (min: number | null | undefined) => (min == null ? '' : String(Math.floor(min / 60)))
const minuut = (min: number | null | undefined) => (min == null ? '' : String(Math.round(min % 60)).padStart(2, '0'))
const samen = (u: string, m: string) => (!u.trim() && !m.trim() ? null : (getal(u) ?? 0) * 60 + (getal(m) ?? 0))

/** Laatste bekende waarde vóór `dag`, als grijze voorbeeldwaarde. */
function vorige<T extends { datum: string }>(alles: Record<string, T>, dag: string, w: (x: T) => number | null | undefined) {
  const r = Object.values(alles).filter((x) => x.datum < dag && w(x) != null).sort((a, b) => b.datum.localeCompare(a.datum))[0]
  return r ? w(r) ?? null : null
}

export function Invullen({
  herstel, gewicht, schermtijd, onBewaar, onDicht,
}: {
  herstel: Record<string, Herstel>
  gewicht: Record<string, Gewicht>
  schermtijd: Record<string, Schermtijd>
  onBewaar: (w: { herstel?: Herstel; gewicht?: Gewicht; schermtijd?: Schermtijd }) => void
  onDicht: () => void
}) {
  const vandaag = vandaagISO()
  const [dag, setDag] = useState(vandaag)
  const schermDag = dagErvoor(dag)
  const laatsteSchaal: Weegschaal = Object.values(gewicht).filter((g) => g.weegschaal).sort((a, b) => b.datum.localeCompare(a.datum))[0]?.weegschaal ?? 'withings-pa'

  const start = (d: string) => {
    const h = herstel[d], g = gewicht[d], s = schermtijd[dagErvoor(d)]
    return {
      h: { u: uur(h?.slaapMinuten), m: minuut(h?.slaapMinuten), readiness: tekst(h?.readiness), score: tekst(h?.slaapScore), hrv: tekst(h?.hrv), rhr: tekst(h?.rusthartslag), temp: tekst(h?.tempAfwijking) },
      g: { kg: g ? tekst(g.kg) : '', schaal: g?.weegschaal ?? laatsteSchaal },
      s: { u: uur(s?.totaalMinuten), m: minuut(s?.totaalMinuten), flits: tekst(s?.aftrek?.[SCHERMTIJD_APPS[0]]) },
    }
  }
  const [w, setW] = useState(() => start(dag))
  const [geraakt, setGeraakt] = useState({ h: false, g: false, s: false })
  const zet = <K extends 'h' | 'g' | 's'>(k: K, veld: keyof (typeof w)[K]) => (v: string) => {
    setW((x) => ({ ...x, [k]: { ...x[k], [veld]: v } }))
    setGeraakt((x) => ({ ...x, [k]: true }))
  }
  function kiesDag(d: string) { setDag(d); setW(start(d)); setGeraakt({ h: false, g: false, s: false }) }

  // Voorbeeldwaarden
  const vb = {
    slaap: vorige(herstel, dag, (x) => x.slaapMinuten), readiness: vorige(herstel, dag, (x) => x.readiness), score: vorige(herstel, dag, (x) => x.slaapScore),
    hrv: vorige(herstel, dag, (x) => x.hrv), rhr: vorige(herstel, dag, (x) => x.rusthartslag), kg: vorige(gewicht, dag, (x) => x.kg),
    scherm: vorige(schermtijd, schermDag, (x) => x.totaalMinuten),
  }

  // Waardes + controles
  const slaap = samen(w.h.u, w.h.m)
  const hv = { readiness: getal(w.h.readiness), score: getal(w.h.score), hrv: getal(w.h.hrv), rhr: getal(w.h.rhr), temp: getal(w.h.temp) }
  const herstelIets = slaap != null || Object.values(hv).some((x) => x != null)
  const n = getal(w.g.kg)
  const kg = n != null && n >= 40 && n <= 200 ? Math.round(n * 10) / 10 : null
  const tikfout = !!w.g.kg.trim() && kg == null
  const totaal = samen(w.s.u, w.s.m), flits = getal(w.s.flits)

  const bH = geraakt.h && herstelIets
  const bG = geraakt.g && kg != null
  const bS = geraakt.s && (totaal != null || flits != null)
  const kan = !tikfout && (bH || bG || bS)

  function bewaar(sluit: () => void) {
    if (!kan) return
    const nu = nuISO()
    onBewaar({
      herstel: bH ? { datum: dag, slaapMinuten: slaap, slaapScore: hv.score, readiness: hv.readiness, hrv: hv.hrv, rusthartslag: hv.rhr, tempAfwijking: hv.temp, bijgewerkt: nu } : undefined,
      gewicht: bG ? { datum: dag, kg: kg!, weegschaal: w.g.schaal, bijgewerkt: nu } : undefined,
      schermtijd: bS ? { datum: schermDag, totaalMinuten: totaal, aftrek: { [SCHERMTIJD_APPS[0]]: flits }, bijgewerkt: nu } : undefined,
    })
    sluit()
  }

  // Volgende-toets springt naar het volgende veld; de laatste sluit het toetsenbord.
  const vak = useRef<HTMLDivElement>(null)
  function volgende(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const velden = [...(vak.current?.querySelectorAll('input') ?? [])]
    const i = velden.indexOf(e.currentTarget)
    if (velden[i + 1]) velden[i + 1].focus()
    else e.currentTarget.blur()
  }
  const invoer = (waarde: string, zetter: (v: string) => void, plek: string | number | null, opties: { dec?: boolean; kort?: boolean; label: string; fout?: boolean }) => (
    <input value={waarde} onChange={(e) => zetter(e.target.value)} onKeyDown={volgende} aria-label={opties.label}
      inputMode={opties.dec ? 'decimal' : 'numeric'} enterKeyHint="next" autoComplete="off"
      placeholder={plek == null ? '' : String(plek).replace('.', ',')} className={`${opties.kort ? 'kort' : ''} ${opties.fout ? 'fout' : ''}`} />
  )

  return (
    <Sheet titel="Ochtend" links="Annuleer" rechts="Bewaar" rechtsUit={!kan} opRechts={bewaar} onDicht={onDicht}>
      <div ref={vak}>
        <div className="b-veld">
          <label>Welke ochtend</label>
          <div className="b-seg" role="tablist">
            {[[vandaag, 'Vandaag'], [dagErvoor(vandaag), 'Gisteren']].map(([d, l]) => (
              <button key={d} type="button" role="tab" aria-selected={dag === d} onClick={() => kiesDag(d)}>{l}</button>
            ))}
          </div>
        </div>

        <h3 className="b-sectie">Vannacht</h3>
        <div className="b-veld">
          <label>Slaap<small>Total sleep</small></label>
          {invoer(w.h.u, zet('h', 'u'), uur(vb.slaap), { kort: true, label: 'Slaap, uren' })}<span className="eh kort">u</span>
          {invoer(w.h.m, zet('h', 'm'), minuut(vb.slaap), { kort: true, label: 'Slaap, minuten' })}<span className="eh kort">m</span>
        </div>
        <div className="b-veld"><label>Readiness</label>{invoer(w.h.readiness, zet('h', 'readiness'), vb.readiness, { label: 'Readiness' })}<span className="eh" /></div>
        <div className="b-veld"><label>Slaapscore</label>{invoer(w.h.score, zet('h', 'score'), vb.score, { label: 'Slaapscore' })}<span className="eh" /></div>
        <div className="b-veld"><label>HRV<small>gemiddeld</small></label>{invoer(w.h.hrv, zet('h', 'hrv'), vb.hrv, { label: 'HRV' })}<span className="eh">ms</span></div>
        <div className="b-veld"><label>Rusthartslag<small>laagste</small></label>{invoer(w.h.rhr, zet('h', 'rhr'), vb.rhr, { label: 'Rusthartslag' })}<span className="eh">bpm</span></div>
        <div className="b-veld">
          <label>Temperatuur<small>afwijking, mag negatief</small></label>
          {/* Het cijfertoetsenbord van iOS heeft geen minteken (Jens, 29-11): daarom een ±-knop. */}
          <button type="button" className="b-plusmin" aria-label="Plus of min"
            onClick={() => { const t = w.h.temp.trim(); zet('h', 'temp')(t.startsWith('-') ? t.slice(1) : `-${t}`) }}>±</button>
          {invoer(w.h.temp, zet('h', 'temp'), '0,0', { dec: true, kort: true, label: 'Temperatuur' })}<span className="eh">°C</span>
        </div>

        <h3 className="b-sectie">Gewicht</h3>
        <div className="b-veld">
          <label>Gewicht<small>{tikfout ? 'Dat lijkt een tikfout' : 'na het toilet, vóór eten'}</small></label>
          {invoer(w.g.kg, zet('g', 'kg'), vb.kg, { dec: true, label: 'Gewicht', fout: tikfout })}<span className="eh">kg</span>
        </div>
        <div className="b-veld">
          <label>Weegschaal</label>
          <div className="b-seg" role="tablist">
            {WEEGSCHALEN.map((s) => (
              <button key={s.waarde} type="button" role="tab" aria-selected={w.g.schaal === s.waarde}
                onClick={() => { setW((x) => ({ ...x, g: { ...x.g, schaal: s.waarde } })); setGeraakt((x) => ({ ...x, g: true })) }}>{s.label}</button>
            ))}
          </div>
        </div>

        <h3 className="b-sectie">Schermtijd {dag === vandaag ? 'gisteren' : 'eergisteren'}</h3>
        <div className="b-veld">
          <label>Totaal<small>Instellingen → Schermtijd</small></label>
          {invoer(w.s.u, zet('s', 'u'), uur(vb.scherm), { kort: true, label: 'Schermtijd, uren' })}<span className="eh kort">u</span>
          {invoer(w.s.m, zet('s', 'm'), minuut(vb.scherm), { kort: true, label: 'Schermtijd, minuten' })}<span className="eh kort">m</span>
        </div>
        <div className="b-veld">
          <label>{SCHERMTIJD_APPS[0]}<small>tijd in de auto, telt niet mee</small></label>
          <input value={w.s.flits} onChange={(e) => zet('s', 'flits')(e.target.value)} onKeyDown={volgende} aria-label={SCHERMTIJD_APPS[0]}
            inputMode="numeric" enterKeyHint="done" autoComplete="off" placeholder="0" />
          <span className="eh">min</span>
        </div>
        <p className="b-noot">Leeg laten mag: alleen wat je invult wordt bewaard.</p>
      </div>
    </Sheet>
  )
}

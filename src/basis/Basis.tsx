import { useEffect, useRef, useState } from 'react'
import type { ClipMoment, ClipStatus, ClipWeek, Gewicht, Herstel, Schermtijd, Taak } from '../types'
import { gisterenISO, nuISO, vandaagISO } from '../lib/datum'
import { langeDag, korteDag, parseTraining, type Model } from '../dashboard/model'
import { InstellingenPagina } from '../dashboard/InstellingenPagina'
import '../dashboard/dashboard.css'
import { Sheet, useSluit } from './Sheet'
import { Invullen } from './Invullen'
import { TaakRij } from './TaakRij'
import { ClipSheet, ClipsTab, heeftClips, type ClipVink } from './Clips'
import './basis.css'

/** Daily, basisversie (sinds 29 nov 2026). Twee tabs: Vandaag en Taken; sinds 30 nov een derde, Clips,
 *  alleen als /clipweek een schema met momenten van vandaag of later heeft geschreven.
 *  Vandaag: ringen (ochtend + taken), training van vandaag, taken om weg te vegen. Meer komt er pas bij
 *  als Jens het mist (zie HISTORY.md, 29-11). */

type Tab = 'vandaag' | 'taken' | 'clips'
type Paneel = 'invullen' | 'training' | 'instellingen' | { taak: Taak } | { clip: ClipMoment } | null

export interface BasisProps {
  m: Model
  taken: Taak[]
  herstel: Record<string, Herstel>
  gewicht: Record<string, Gewicht>
  schermtijd: Record<string, Schermtijd>
  syncFout?: string
  syncBezig: boolean
  gekoppeld: boolean
  onSync: () => void
  onGewijzigd: () => void
  onInvulBewaar: (w: { herstel?: Herstel; gewicht?: Gewicht; schermtijd?: Schermtijd }) => void
  onAfvinken: (t: Taak, klaar: boolean) => void
  onToevoegen: (tekst: string) => void
  onTaakBewaar: (t: Taak) => void
  clipsWeek: ClipWeek | null
  clipsStatus: Record<string, ClipStatus>
  onClipVinken: (id: string, v: ClipVink) => void
}

const kg1 = (n: number) => n.toFixed(1).replace('.', ',')
const hm = (min: number) => `${Math.floor(min / 60)}u${String(Math.round(min % 60)).padStart(2, '0')}`
const netto = (s?: Schermtijd) => (s?.totaalMinuten == null ? null : Math.max(0, s.totaalMinuten - (Object.values(s.aftrek ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0))))

const ICOON = {
  vandaag: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></svg>,
  taken: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6" /><path d="M8.2 12.4l2.6 2.6 5-5.4" /></svg>,
  clips: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.4" y="4.4" width="17.2" height="15.2" rx="3.6" /><path d="M10.2 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none" /></svg>,
  chev: <svg className="b-chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 1.5L6.5 7l-5 5.5" /></svg>,
}

/** iOS 26-fout als beginscherm-app: de webview begint bovenin (safe-area boven > 0) maar is maar
 *  `scherm − safe-area boven` hoog, dus onderaan blijft een gat ter grootte van de statusbalk.
 *  Dat stuk tekent iOS niet; basis.css laat dan de extra ruimte voor de home-balk weg (class b-gat op <html>). */
function meetGat() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);visibility:hidden'
  document.body.appendChild(probe)
  const boven = parseFloat(getComputedStyle(probe).paddingTop) || 0
  probe.remove()
  const staand = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  const tekort = screen.height - window.innerHeight // Daily draait alleen staand (manifest)
  const gat = staand && boven > 0 && Math.abs(tekort - boven) <= 2 ? boven : 0
  document.documentElement.style.setProperty('--b-gat', `${gat}px`)
  document.documentElement.classList.toggle('b-gat', gat > 0)
  return gat
}

export function Basis(p: BasisProps) {
  useEffect(() => {
    meetGat()
    const opnieuw = () => meetGat()
    window.addEventListener('resize', opnieuw)
    return () => window.removeEventListener('resize', opnieuw)
  }, [])
  const [tab, setTab] = useState<Tab>('vandaag')
  const [paneel, setPaneel] = useState<Paneel>(null)
  const vandaag = vandaagISO()

  // Taken van vandaag = gekozen voor vandaag (open) + wat vandaag is afgevinkt.
  const klaarVandaag = p.taken.filter((t) => t.klaar && !t.verwijderd && (t.klaarOp ?? '').startsWith(vandaag))
  const vandaagLijst = [...p.m.taken.gekozen.map((g) => g.taak), ...klaarVandaag]

  const clipsTab = heeftClips(p.clipsWeek)
  const tabs: Tab[] = clipsTab ? ['vandaag', 'taken', 'clips'] : ['vandaag', 'taken']
  const actief: Tab = tab === 'clips' && !clipsTab ? 'vandaag' : tab
  const LABEL: Record<Tab, string> = { vandaag: 'Vandaag', taken: 'Taken', clips: 'Clips' }

  const naarTab = (t: Tab) => {
    if (t === actief) window.scrollTo({ top: 0, behavior: 'smooth' })
    else { setTab(t); window.scrollTo(0, 0) }
  }

  return (
    <div className="b-app">
      <main className="b-scroll">
        {actief === 'vandaag' && <Vandaag {...p} vandaagLijst={vandaagLijst} open={setPaneel} />}
        {actief === 'taken' && <TakenTab {...p} vandaagLijst={vandaagLijst} open={setPaneel} />}
        {actief === 'clips' && <ClipsTab week={p.clipsWeek} status={p.clipsStatus} onOpen={(clip) => setPaneel({ clip })} />}
      </main>
      <div className="b-tabplek"><nav className="b-tabbar" aria-label="Tabs">
        {tabs.map((t) => (
          <button key={t} type="button" aria-selected={actief === t} onClick={() => naarTab(t)}>
            {ICOON[t]}{LABEL[t]}
          </button>
        ))}
      </nav></div>

      {paneel === 'invullen' && (
        <Invullen herstel={p.herstel} gewicht={p.gewicht} schermtijd={p.schermtijd} onBewaar={p.onInvulBewaar} onDicht={() => setPaneel(null)} />
      )}
      {paneel === 'training' && <TrainingSheet m={p.m} onDicht={() => setPaneel(null)} />}
      {paneel === 'instellingen' && (
        <Sheet titel="Instellingen" links="Klaar" vol onDicht={() => setPaneel(null)}>
          <div className="b-instellingen">
            <InstellingenPagina vandaag={vandaag} syncBezig={p.syncBezig} syncFout={p.syncFout} onSync={p.onSync} onGewijzigd={p.onGewijzigd} />
          </div>
        </Sheet>
      )}
      {paneel && typeof paneel === 'object' && 'clip' in paneel && (
        <ClipSheet m={paneel.clip} status={p.clipsStatus} onVink={p.onClipVinken} onDicht={() => setPaneel(null)} />
      )}
      {paneel && typeof paneel === 'object' && 'taak' in paneel && (
        <Sheet titel="Taak" onDicht={() => setPaneel(null)}>
          <TaakOpties taak={paneel.taak} onBewaar={p.onTaakBewaar} />
        </Sheet>
      )}
    </div>
  )
}

/* ───────────────────────── Vandaag ───────────────────────── */

function Vandaag(p: BasisProps & { vandaagLijst: Taak[]; open: (x: Paneel) => void }) {
  const vandaag = vandaagISO()
  const h = p.herstel[vandaag], g = p.gewicht[vandaag], s = p.schermtijd[gisterenISO()]
  const delen = [h, g, s].filter(Boolean).length
  // Bestanden voor de inbox (zoals de checklist van het oude dashboard): kassarapport en uren van gisteren, op maandag
  // het ABN-afschrift. "Klaar" = door de Mac verwerkt (model.ts, checklist). Bregje is elke dag open.
  const bestanden = p.m.checklist.filter((c) => ['kassa', 'uren', 'abn'].includes(c.id))
  const openBestanden = bestanden.filter((c) => !c.klaar)
  const ochtendKlaar = delen + bestanden.length - openBestanden.length
  const ochtendTotaal = 3 + bestanden.length
  const nScherm = netto(s)
  const open = p.vandaagLijst.filter((t) => !t.klaar)
  const af = p.vandaagLijst.filter((t) => t.klaar)

  const ochtendWaardes = [h?.hrv != null ? `HRV ${h.hrv}` : null, g ? `${kg1(g.kg)} kg` : null, nScherm != null ? hm(nScherm) : null].filter(Boolean).join(' · ')

  return (
    <div className="b-pagina">
      <header className="b-kop">
        <p>{langeDag(vandaag)}</p>
        <h1>Vandaag</h1>
        <Melding {...p} />
      </header>

      <Ringen ochtend={ochtendKlaar / ochtendTotaal} taken={p.vandaagLijst.length ? af.length / p.vandaagLijst.length : 1}>
        <button type="button" className="b-leg" onClick={() => p.open('invullen')}>
          <small><i style={{ background: 'var(--b-ring2)' }} />Ochtend</small>
          <b>{ochtendKlaar === ochtendTotaal ? 'Klaar' : `${ochtendKlaar} van ${ochtendTotaal}`}</b>
          <small>{delen ? ochtendWaardes || 'tik om te wijzigen' : 'herstel, gewicht, schermtijd'}</small>
        </button>
        <div className="b-leg">
          <small><i style={{ background: 'var(--b-accent)' }} />Taken</small>
          <b>{p.vandaagLijst.length ? `${af.length}/${p.vandaagLijst.length}` : '–'}</b>
          <small>{!p.vandaagLijst.length ? 'niets gepland' : !open.length ? (ochtendKlaar === ochtendTotaal ? 'Alles rond' : 'af, nu je ochtend nog') : `nog ${open.length} te gaan`}</small>
        </div>
      </Ringen>

      {openBestanden.length > 0 && (
        <div className="b-inbox">
          <small>Nog in de inbox</small>
          <div className="b-chips">
            {openBestanden.map((c) => <span key={c.id} className="b-chip"><i />{c.id === 'abn' ? 'ABN-afschrift' : c.label}</span>)}
          </div>
        </div>
      )}

      {delen < 3 && (
        <button type="button" className="b-knop" onClick={() => p.open('invullen')}>{delen === 0 ? 'Ochtend invullen' : 'Ochtend aanvullen'}</button>
      )}

      <TrainingKaart m={p.m} onOpen={() => p.open('training')} />

      <section className="b-taken">
        <div className="b-h"><h2>Taken</h2></div>
        {!p.vandaagLijst.length && <p className="b-leeg">Niets gepland voor vandaag.</p>}
        {/* Tik op de rij opent de opties; afvinken alleen met het rondje of vegen (per ongeluk tikken zette taken terug, 29-11). */}
        {[...open, ...af].map((t) => <TaakRij key={t.id} taak={t} onAf={(k) => p.onAfvinken(t, k)} onTik={() => p.open({ taak: t })} />)}
        {open.length > 0 && <p className="b-hint">Veeg naar rechts om af te vinken</p>}
      </section>
    </div>
  )
}

/** Alleen iets zeggen als er iets mis is: niet gekoppeld of sync mislukt. */
function Melding(p: BasisProps & { open: (x: Paneel) => void }) {
  if (p.gekoppeld && !p.syncFout) return null
  return (
    <button type="button" className="b-melding" onClick={() => p.open('instellingen')}>
      {p.gekoppeld ? 'Synchroniseren mislukt · bekijk' : 'Niet gekoppeld · koppel in Instellingen'}
    </button>
  )
}

/** Twee ringen zoals Activity: binnen de ochtend (oranje), buiten de taken (groen).
 *  Als beide rond worden terwijl je kijkt, volgt één keer een klein moment: pop, echo en een vinkje. */
const OMTREK = { a: 2 * Math.PI * 56, b: 2 * Math.PI * 36 }
function Ringen({ ochtend, taken, children }: { ochtend: number; taken: number; children: React.ReactNode }) {
  const [getekend, setGetekend] = useState(false)
  const [vier, setVier] = useState(false)
  const vorigRond = useRef<boolean | null>(null)
  const rond = ochtend >= 1 && taken >= 1

  // Eerst leeg tekenen, dan vollopen: bij openen zie je de ringen even vollopen.
  useEffect(() => { const r = requestAnimationFrame(() => requestAnimationFrame(() => setGetekend(true))); return () => cancelAnimationFrame(r) }, [])
  useEffect(() => {
    if (vorigRond.current === false && rond) { setVier(true); navigator.vibrate?.([10, 60, 18]) }
    if (!rond) setVier(false)
    vorigRond.current = rond
  }, [rond])

  const stijl = (k: 'a' | 'b', p: number) => {
    const v = getekend ? Math.min(1, p) : 0
    return { strokeDasharray: OMTREK[k], strokeDashoffset: OMTREK[k] * (1 - v), opacity: v > 0 ? 1 : 0 }
  }
  return (
    <div className={`b-ringhero ${rond && getekend ? 'rond' : ''} ${vier ? 'vier' : ''}`}>
      <svg className="b-ringen" viewBox="0 0 132 132" role="img"
        aria-label={`Ochtend ${Math.round(ochtend * 100)}%, taken ${Math.round(taken * 100)}%`}>
        <circle className="baan a" cx="66" cy="66" r="56" /><circle className="baan b" cx="66" cy="66" r="36" />
        <circle className="vul a" cx="66" cy="66" r="56" style={stijl('a', taken)} />
        <circle className="vul b" cx="66" cy="66" r="36" style={stijl('b', ochtend)} />
        <circle className="echo" cx="66" cy="66" r="62" />
        <path className="ok" d="M55.5 66.5l7.5 7.5L77 59" />
      </svg>
      <div className="b-leg-lijst">{children}</div>
    </div>
  )
}

/* ───────────────────────── Training ───────────────────────── */

function trainingVan(m: Model) {
  const vanVandaag = m.brief?.datum === m.vandaag
  if (!vanVandaag) return { soort: 'onbekend' as const }
  if (m.dag.rust) return { soort: 'rust' as const, volgende: m.training.volgende }
  const t = m.training.tekst ? parseTraining(m.training.tekst) : null
  const [naam, uitleg] = (t?.titel ?? m.dag.titel).split(/\s+[—–-]\s+/)
  const mooi = (x: string) => (x === x.toUpperCase() ? x.charAt(0) + x.slice(1).toLowerCase() : x)
  return { soort: 'training' as const, naam: m.dag.titel || mooi(naam), uitleg: uitleg ?? null, t }
}

function TrainingKaart({ m, onOpen }: { m: Model; onOpen: () => void }) {
  const tr = trainingVan(m)
  if (tr.soort === 'onbekend') {
    return <div className="b-kaart"><span className="tekst"><small>Training</small><b>Nog geen brief</b><span className="sub">De training van vandaag komt na de ochtendbrief.</span></span></div>
  }
  if (tr.soort === 'rust') {
    return (
      <div className="b-kaart"><span className="tekst"><small>Training</small><b>Rustdag</b>
        {tr.volgende && <span className="sub">Volgende: {tr.volgende.titel}, {tr.volgende.dagnaam}</span>}</span></div>
    )
  }
  return (
    <button type="button" className="b-kaart" onClick={onOpen}>
      <span className="tekst"><small>Training vandaag</small><b>{tr.naam}</b>
        {(tr.uitleg || tr.t) && <span className="sub">{[tr.uitleg, tr.t?.oefeningen.length ? `${tr.t.oefeningen.length} oefeningen` : null].filter(Boolean).join(', ')}</span>}</span>
      {ICOON.chev}
    </button>
  )
}

/** "80 kg × 16 (eerst RIR 2 · RPE 8 halen) · (RIR 2 · RPE 8)" → "80 kg × 16 · RIR 2 · RPE 8" */
const netteSet = (s: string) => s.replace(/\s*\(eerst [^)]*halen\)\s*·?/g, ' · ').replace(/\(([^)]*)\)/g, '$1').replace(/\s{2,}/g, ' ').replace(/[\s·]+$/, '').trim()

function TrainingSheet({ m, onDicht }: { m: Model; onDicht: () => void }) {
  const tr = trainingVan(m)
  if (tr.soort !== 'training') return null
  return (
    <Sheet titel={tr.naam} onDicht={onDicht}>
      {tr.uitleg && <p className="b-noot" style={{ marginTop: 0, marginBottom: 8 }}>{tr.uitleg}</p>}
      {tr.t?.oefeningen.map((o, i) => (
        <div key={i} className="b-oef">
          <b>{i + 1}. {o.naam}</b>
          {o.sets.map((s, j) => <span key={j}>{netteSet(s)}</span>)}
          {o.noten.slice(0, 2).map((n, j) => <em key={j}>{n}</em>)}
        </div>
      ))}
      {tr.t && tr.t.algemeen.length > 0 && <div className="b-noot">{tr.t.algemeen.map((r, i) => <p key={i}>{r}</p>)}</div>}
      <p className="b-noot">Loggen doe je in Hevy.</p>
    </Sheet>
  )
}

/* ───────────────────────── Taken ───────────────────────── */

function TakenTab(p: BasisProps & { vandaagLijst: Taak[]; open: (x: Paneel) => void }) {
  const [nieuw, setNieuw] = useState('')
  const open = p.vandaagLijst.filter((t) => !t.klaar)
  const af = p.vandaagLijst.filter((t) => t.klaar)
  const later = p.m.taken.overig.map((o) => o.taak)
  const geplandOp = (t: Taak) => t.gepland ?? p.m.taken.overig.find((o) => o.taak.id === t.id)?.v?.gepland ?? null

  function toevoegen() {
    const t = nieuw.trim()
    if (!t) return
    p.onToevoegen(t)
    setNieuw('')
  }

  return (
    <div className="b-pagina">
      <header className="b-kop"><p>{open.length + later.length} open</p><h1>Taken</h1><Melding {...p} /></header>
      <input className="b-nieuw" value={nieuw} onChange={(e) => setNieuw(e.target.value)} placeholder="Nieuwe taak"
        enterKeyHint="done" autoComplete="off" aria-label="Nieuwe taak"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); toevoegen(); (e.target as HTMLInputElement).blur() } }} />

      <section className="b-taken">
        <div className="b-h"><h2>Vandaag</h2><span>{p.vandaagLijst.length ? `${af.length}/${p.vandaagLijst.length}` : ''}</span></div>
        {!p.vandaagLijst.length && <p className="b-leeg">Niets gepland voor vandaag.</p>}
        {[...open, ...af].map((t) => (
          <TaakRij key={t.id} taak={t} onAf={(k) => p.onAfvinken(t, k)} onTik={() => p.open({ taak: t })} />
        ))}
      </section>

      <section className="b-taken">
        <div className="b-h"><h2>Later</h2></div>
        {!later.length && <p className="b-leeg">Niets.</p>}
        {later.map((t) => {
          const d = geplandOp(t)
          return <TaakRij key={t.id} taak={t} sub={t.later ? 'later' : d && d > vandaagISO() ? korteDag(d) : null}
            onAf={(k) => p.onAfvinken(t, k)} onTik={() => p.open({ taak: t })} />
        })}
      </section>

      <button type="button" className="b-link" onClick={() => p.open('instellingen')}>Instellingen</button>
    </div>
  )
}

function TaakOpties({ taak, onBewaar }: { taak: Taak; onBewaar: (t: Taak) => void }) {
  const sluit = useSluit()
  const [zeker, setZeker] = useState(false)
  const zet = (x: Partial<Taak>) => { onBewaar({ ...taak, ...x, bijgewerkt: nuISO() }); sluit() }
  return (
    <>
      <p style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-.015em', margin: '4px 0 6px' }}>{taak.tekst}</p>
      <button type="button" className="b-knop zacht" onClick={() => zet({ gepland: vandaagISO(), later: false })}>
        Vandaag doen
      </button>
      <button type="button" className="b-knop zacht" style={{ marginTop: 10 }} onClick={() => zet({ gepland: null, later: true })}>Later</button>
      <button type="button" className="b-knop gevaar" onClick={() => (zeker ? zet({ verwijderd: true }) : setZeker(true))}>
        {zeker ? 'Echt verwijderen?' : 'Verwijderen'}
      </button>
      {taak.klaar && <p className="b-noot">Afgevinkt. Tik op het rondje om hem weer open te zetten.</p>}
    </>
  )
}

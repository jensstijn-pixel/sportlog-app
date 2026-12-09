import { useRef, useState } from 'react'
import type { EtenDag, EtenItem, EtenWeek, VrijMoment } from '../types'
import { parseISO, vandaagISO, weekDagen } from '../lib/datum'
import { Sheet } from './Sheet'

/** Eten-tab (sinds 2 dec 2026). Toont het dagsjabloon van vandaag, de komende dagen en (za/zo) de
 *  boodschappen voor volgende week. Alles komt van de Mac (voeding/week.json); de app telt niets en
 *  vinkt niets af: het idee is juist dat Jens niet meer bijhoudt (Bregje-Voeding/HISTORY.md, 2-12).
 *  Uitzondering sinds 9 dec 2026: vrije momenten (uit eten, afhaal, cake) tik je aan, zodat ze bij het plan
 *  horen in plaats van het te breken. Geen calorieën, alleen een teller per week (check full body + cut). */

const getal = (n: number) => n.toLocaleString('nl-NL')
const CHEV = <svg className="b-chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 1.5L6.5 7l-5 5.5" /></svg>

type Open = { werk: EtenItem } | { dag: EtenDag } | null

interface EtenTabProps {
  week: EtenWeek | null
  vrij: VrijMoment[]
  onVrijErbij: () => void
  onVrijWeg: (m: VrijMoment) => void
  melding?: React.ReactNode
}

export function EtenTab({ week, vrij, onVrijErbij, onVrijWeg, melding }: EtenTabProps) {
  const [open, setOpen] = useState<Open>(null)
  const vandaag = vandaagISO()
  const dagen = (week?.dagen ?? []).filter((d) => d.datum >= vandaag)
  const nu = dagen[0]?.datum === vandaag ? dagen[0] : null
  const later = nu ? dagen.slice(1) : dagen

  return (
    <div className="b-pagina">
      <header className="b-kop">
        <p>{nu ? [nu.label, nu.dienst].filter(Boolean).join(' · ') : 'Eetschema'}</p>
        <h1>Eten</h1>
        {melding}
        {week && !week.agendaVers && <span className="b-melding">Rooster niet opgehaald: dagtypes kunnen afwijken.</span>}
      </header>

      {!nu && <p className="b-leeg" style={{ marginBottom: 30 }}>Het schema van vandaag komt met de ochtendbrief.</p>}
      {nu && (
        <section className="b-eten">
          <div className="b-h"><h2>Vandaag</h2><span>≈ {getal(nu.kcal)} kcal</span></div>
          <DagItems dag={nu} onWerk={(w) => setOpen({ werk: w })} />
        </section>
      )}

      <VrijeMomenten vrij={vrij} per={week?.vrijPerWeek ?? 2} onErbij={onVrijErbij} onWeg={onVrijWeg} />

      {later.length > 0 && (
        <section className="b-eten">
          <div className="b-h"><h2>Komende dagen</h2></div>
          {later.map((d) => (
            <button key={d.datum} type="button" className="b-rij" onClick={() => setOpen({ dag: d })}>
              <span className="tekst">{d.dag} · {d.label}
                <small>{werkregel(d)}</small></span>
              {CHEV}
            </button>
          ))}
        </section>
      )}

      {week?.boodschappen && (
        <section className="b-eten">
          <div className="b-h"><h2>Boodschappen</h2><span>{week.boodschappen.week}</span></div>
          {week.boodschappen.items.map((b) => (
            <div key={b.product} className="b-rij"><span className="tekst">{b.product}</span><span className="w">{b.aantal}</span></div>
          ))}
          <p className="b-noot" style={{ marginTop: 8 }}>{week.boodschappen.noot}</p>
        </section>
      )}

      {week && (
        <section className="b-eten">
          <div className="b-h"><h2>Spelregels</h2></div>
          <ul className="b-regels">{week.regels.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}

      {open && 'werk' in open && week && (
        <Sheet titel={`Op werk${open.werk.tijd ? ` · ${open.werk.tijd}` : ''}`} onDicht={() => setOpen(null)}>
          <WerkKeuze week={week} item={open.werk} />
        </Sheet>
      )}
      {open && 'dag' in open && (
        <Sheet titel={open.dag.dag} onDicht={() => setOpen(null)}>
          <p className="b-noot" style={{ marginTop: 0, marginBottom: 6 }}>
            {[open.dag.label, open.dag.dienst, `≈ ${getal(open.dag.kcal)} kcal`].filter(Boolean).join(' · ')}
            {!open.dag.roosterBekend && ' · rooster nog niet bekend'}
          </p>
          <DagItems dag={open.dag} onWerk={(w) => setOpen({ werk: w })} />
        </Sheet>
      )}
    </div>
  )
}

/** "Di 9 dec" */
function dagKort(iso: string) {
  const s = parseISO(iso).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Teller voor deze week (ma–zo). Eén tik = één moment; een dubbele tik binnen 2 s telt één keer. */
function VrijeMomenten({ vrij, per, onErbij, onWeg }: { vrij: VrijMoment[]; per: number; onErbij: () => void; onWeg: (m: VrijMoment) => void }) {
  const laatsteTik = useRef(0)
  const dagen = weekDagen(new Date())
  const deze = vrij
    .filter((m) => !m.verwijderd && m.datum >= dagen[0] && m.datum <= dagen[6])
    .sort((a, b) => (a.gemaakt < b.gemaakt ? -1 : 1))
  const n = deze.length
  const vandaagAl = deze.some((m) => m.datum === vandaagISO())
  const tik = () => {
    const nu = Date.now()
    if (nu - laatsteTik.current < 2000) return
    laatsteTik.current = nu
    onErbij()
  }

  return (
    <section className="b-eten">
      <div className="b-h"><h2>Vrije momenten</h2><span className={n > per ? 'b-over' : undefined}>{n} van {per} deze week</span></div>
      <div className="b-bollen" aria-hidden="true">
        {Array.from({ length: Math.max(per, n) }, (_, i) => <i key={i} data-vol={i < n} data-over={i >= per} />)}
      </div>
      {deze.map((m) => (
        <div key={m.id} className="b-rij">
          <span className="tekst">{dagKort(m.datum)} · {m.gemaakt.slice(11, 16)}</span>
          <button type="button" className="b-weg" onClick={() => onWeg(m)}>Weghalen</button>
        </div>
      ))}
      <button type="button" className="b-knop zacht b-vrijknop" onClick={tik}>Vrij moment aantikken</button>
      <p className="b-noot">{vandaagAl
        ? 'Genoteerd. Je volgende maaltijd is gewoon weer schema.'
        : 'Uit eten, afhaal, lunchen of cake: tik het aan. Daarna is je volgende maaltijd gewoon weer schema.'}</p>
    </section>
  )
}

function werkregel(d: EtenDag) {
  const werk = d.items.filter((i) => i.soort === 'werk')
  if (!werk.length) return d.dienst ? `Dienst ${d.dienst}` : 'Thuis eten'
  return werk.map((w) => `${w.tijd} ${w.omschrijving}`).join(' · ')
}

function DagItems({ dag, onWerk }: { dag: EtenDag; onWerk: (w: EtenItem) => void }) {
  return (
    <div className="b-etenlijst">
      {dag.items.map((i, n) => {
        const inhoud = (
          <>
            <span className="tijd">{i.tijd ?? '—'}</span>
            <span className="tekst">{i.soort === 'werk' ? i.omschrijving : i.wat}
              <small>{i.soort === 'werk' ? 'Op werk · tik voor andere keuzes' : i.omschrijving}</small></span>
          </>
        )
        return i.soort === 'werk'
          ? <button key={n} type="button" className="b-rij" onClick={() => onWerk(i)}>{inhoud}{CHEV}</button>
          : <div key={n} className="b-rij">{inhoud}</div>
      })}
    </div>
  )
}

function WerkKeuze({ week, item }: { week: EtenWeek; item: EtenItem }) {
  const voorstel = item.voorstel ? week.maaltijden[item.voorstel] : null
  const anders = week.rotatie.filter((nr) => nr !== item.voorstel)
  return (
    <>
      {voorstel && (
        <div className="b-oef" style={{ paddingTop: 2 }}>
          <b>{voorstel.naam}</b>
          {voorstel.onderdelen.map((o) => <span key={o}>{o}</span>)}
          <em>≈ {getal(voorstel.kcal)} kcal · {voorstel.eiwit} g eiwit</em>
        </div>
      )}
      <p className="b-sectie">Of kies</p>
      {anders.map((nr) => {
        const m = week.maaltijden[nr]
        return (
          <div key={nr} className="b-oef">
            <b>{m.naam}</b>
            <span>{m.onderdelen.join(' · ')}</span>
            <em>≈ {getal(m.kcal)} kcal · {m.eiwit} g eiwit</em>
          </div>
        )
      })}
      <p className="b-noot">Ze liggen dicht bij elkaar: kies gewoon waar je zin in hebt.</p>
    </>
  )
}

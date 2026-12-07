import { useState } from 'react'
import type { Dataset, HerstelPunt } from '../types'
import { vandaagISO } from '../lib/datum'
import { gem14, komma, korteDag, langeDag, perDag } from '../dashboard/model'
import { TijdGrafiek } from '../dashboard/TijdGrafiek'
import { Sheet } from './Sheet'

/** Vannacht (sinds 7 dec 2026): de cijfers komen uit de Oura API via de Mac (tracking/dataset.json),
 *  Jens vult niets meer in. Volgorde = wat hij het belangrijkst vindt: slaapduur, HRV, readiness.
 *  Kleuren volgen de drempels van de brief (Daily-app oura.py): oranje = signaal, groen = duidelijk beter,
 *  rood = temperatuur. Activiteit tonen we bewust niet: de ring gaat alleen 's nachts om. */

const hm = (min: number) => `${Math.floor(min / 60)}u${String(Math.round(min % 60)).padStart(2, '0')}`
const min = (n: number) => (Math.abs(n) >= 60 ? hm(Math.abs(n)) : `${Math.abs(n)} min`)
const teken = (n: number) => (n >= 0 ? '+' : '−')
const hoofd = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

type Toon = 'goed' | 'let' | 'slecht' | ''
interface Stat { label: string; waarde: string; delta: string | null; toon: Toon }

const CHEV = <svg className="b-chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 1.5L6.5 7l-5 5.5" /></svg>

/** De nacht om te tonen: die van vandaag, anders de laatste met slaapdata. */
function kiesNacht(ds: Dataset | null) {
  const met = (ds?.herstel ?? []).filter((p) => p.slaap_min != null || p.hrv != null)
  const laatste = met[met.length - 1] ?? null
  return { h: laatste, vanVandaag: laatste?.datum === vandaagISO() }
}

/** 14-daags gemiddelde: dat van de Mac (zelfde getal als de brief), anders zelf uitgerekend. */
function gemiddelden(ds: Dataset) {
  const g = ds.nacht?.gemiddelde
  const p = ds.herstel
  return {
    slaap: g?.slaap_min ?? gem14(p, (x) => x.slaap_min),
    hrv: g?.hrv ?? gem14(p, (x) => x.hrv),
    readiness: g?.readiness ?? gem14(p, (x) => x.readiness),
    slaapscore: g?.slaapscore ?? gem14(p, (x) => x.slaapscore),
    rhr: g?.rusthartslag ?? gem14(p, (x) => x.rusthartslag),
  }
}

function afwijkingen(h: HerstelPunt, g: ReturnType<typeof gemiddelden>) {
  const slaap = h.slaap_min != null && g.slaap != null ? Math.round(h.slaap_min - g.slaap) : null
  const hrv = h.hrv != null && g.hrv ? Math.round(((h.hrv - g.hrv) / g.hrv) * 100) : null
  const ready = h.readiness != null && g.readiness != null ? Math.round(h.readiness - g.readiness) : null
  const rhr = h.rusthartslag != null && g.rhr != null ? Math.round(h.rusthartslag - g.rhr) : null
  return {
    slaap: { tekst: slaap == null ? null : `${teken(slaap)}${min(slaap)}`, toon: (slaap != null && slaap < -60 ? 'let' : '') as Toon },
    hrv: { tekst: hrv == null ? null : `${teken(hrv)}${Math.abs(hrv)}%`, toon: (hrv == null ? '' : hrv < -10 ? 'let' : hrv > 10 ? 'goed' : '') as Toon },
    readiness: { tekst: ready == null ? null : `${teken(ready)}${Math.abs(ready)}`, toon: (h.readiness != null && h.readiness < 70 ? 'let' : '') as Toon },
    rhr: { tekst: rhr == null ? null : `${teken(rhr)}${Math.abs(rhr)}`, toon: (rhr == null ? '' : rhr > 5 ? 'let' : rhr < -3 ? 'goed' : '') as Toon },
    temp: { toon: (h.temp != null && h.temp > 0.5 ? 'slecht' : '') as Toon },
  }
}

function trio(h: HerstelPunt, af: ReturnType<typeof afwijkingen>): Stat[] {
  return [
    { label: 'slaap', waarde: h.slaap_min != null ? hm(h.slaap_min) : '–', delta: af.slaap.tekst, toon: af.slaap.toon },
    { label: 'HRV', waarde: h.hrv != null ? `${h.hrv}` : '–', delta: af.hrv.tekst, toon: af.hrv.toon },
    { label: 'readiness', waarde: h.readiness != null ? `${h.readiness}` : '–', delta: af.readiness.tekst, toon: af.readiness.toon },
  ]
}

function Trio({ stats, groot }: { stats: Stat[]; groot?: boolean }) {
  return (
    <span className={`b-trio ${groot ? 'groot' : ''}`}>
      {stats.map((s) => (
        <span key={s.label}>
          <b>{s.waarde}{s.label === 'HRV' && s.waarde !== '–' && <i> ms</i>}</b>
          <small>{s.label}</small>
          {s.delta && <em className={s.toon}>{s.delta}</em>}
        </span>
      ))}
    </span>
  )
}

const bedtijd = (h: HerstelPunt) => (h.naar_bed && h.opgestaan ? `${h.naar_bed}–${h.opgestaan}` : null)

export function NachtKaart({ ds, onOpen }: { ds: Dataset | null; onOpen: () => void }) {
  const { h, vanVandaag } = kiesNacht(ds)
  if (!ds || !h) return null
  if (!vanVandaag) {
    return (
      <button type="button" className="b-kaart" onClick={onOpen}>
        <span className="tekst"><small>Vannacht</small><b>Nog niet binnen</b>
          <span className="sub">Open even de Oura-app om te syncen</span></span>
        {CHEV}
      </button>
    )
  }
  const g = gemiddelden(ds)
  const af = afwijkingen(h, g)
  const extra = [h.slaapscore != null ? `slaapscore ${h.slaapscore}${h.slaapscore_band ? ` (${h.slaapscore_band})` : ''}` : null,
    h.rusthartslag != null ? `rusthartslag ${h.rusthartslag}` : null].filter(Boolean).join(' · ')
  return (
    <button type="button" className="b-kaart b-nacht" onClick={onOpen}>
      <span className="tekst">
        <small>Vannacht{bedtijd(h) ? ` · ${bedtijd(h)}` : ''}</small>
        <Trio stats={trio(h, af)} />
        {extra && <span className="sub">{hoofd(extra)}</span>}
      </span>
      {CHEV}
    </button>
  )
}

type Metriek = 'slaap' | 'hrv' | 'readiness' | 'rhr'
const METRIEK: Record<Metriek, { label: string; kleur: string; waarde: (h: HerstelPunt) => number | null; fmt: (n: number) => string; soort?: 'staaf' }> = {
  slaap: { label: 'Slaap', kleur: 'var(--indigo)', waarde: (h) => h.slaap_min, fmt: (n) => hm(n), soort: 'staaf' },
  hrv: { label: 'HRV', kleur: 'var(--orange)', waarde: (h) => h.hrv, fmt: (n) => `${Math.round(n)} ms` },
  readiness: { label: 'Readiness', kleur: 'var(--green)', waarde: (h) => h.readiness, fmt: (n) => `${Math.round(n)}` },
  rhr: { label: 'Rust-HS', kleur: 'var(--red)', waarde: (h) => h.rusthartslag, fmt: (n) => `${Math.round(n)} bpm` },
}

function Rij({ l, s, w, toon = '' }: { l: string; s?: string | null; w: string; toon?: Toon }) {
  return (
    <div className="b-rij b-nachtrij">
      <span className="tekst">{l}{s && <small>{s}</small>}</span>
      <span className={`w ${toon}`}>{w}</span>
    </div>
  )
}

export function NachtSheet({ ds, onDicht }: { ds: Dataset | null; onDicht: () => void }) {
  const [metriek, setMetriek] = useState<Metriek>('slaap')
  const [dagen, setDagen] = useState<14 | 90>(14)
  const { h, vanVandaag } = kiesNacht(ds)
  if (!ds || !h) return null
  const g = gemiddelden(ds)
  const af = afwijkingen(h, g)
  const nacht = ds.nacht?.datum === h.datum ? ds.nacht : null
  const def = METRIEK[metriek]
  const punten = perDag(ds.herstel, dagen, def.waarde)
  const gemeten = punten.filter((p) => p.waarde != null).length
  const gemMetriek = { slaap: g.slaap, hrv: g.hrv, readiness: g.readiness, rhr: g.rhr }[metriek]
  const fase = (m?: number | null) => (m != null ? hm(m) : '–')
  const pct = (m?: number | null) => (m != null && h.slaap_min ? ` · ${Math.round((m / h.slaap_min) * 100)}%` : '')

  return (
    <Sheet titel="Vannacht" vol onDicht={onDicht}>
      <p className="b-noot" style={{ marginTop: 0 }}>
        {vanVandaag ? hoofd(langeDag(h.datum)) : `Nog geen nacht van vandaag. Dit is ${korteDag(h.datum)}.`}
        {bedtijd(h) ? ` · ${bedtijd(h)}` : ''}
      </p>
      <div className="b-nachtkop"><Trio stats={trio(h, af)} groot /></div>

      {nacht?.reflectie && <p className="b-nachttekst">{nacht.reflectie}</p>}
      {nacht && (
        <div className="b-chips" style={{ marginTop: 12 }}>
          {nacht.signalen.length
            ? nacht.signalen.map((s) => <span key={s.sleutel} className={`b-chip ${s.ernst >= 2 ? 'zwaar' : ''}`}><i />{s.tekst}</span>)
            : <span className="b-chip rustig"><i />Alles binnen je normale marges</span>}
        </div>
      )}

      <h3 className="b-sectie">Verloop</h3>
      <div className="b-seg b-seg-vol" role="tablist" aria-label="Wat je ziet">
        {(Object.keys(METRIEK) as Metriek[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={metriek === k} onClick={() => setMetriek(k)}>{METRIEK[k].label}</button>
        ))}
      </div>
      <div className="b-grafiekkop">
        <b style={{ color: def.kleur }}>{def.waarde(h) != null ? def.fmt(def.waarde(h)!) : '–'}</b>
        <span>{gemMetriek != null ? `gem. 14 dagen ${def.fmt(gemMetriek)}` : ''}</span>
      </div>
      <TijdGrafiek punten={punten} kleur={def.kleur} gem={gemMetriek} formatteer={def.fmt} soort={def.soort} />
      <div className="b-grafiekvoet">
        <span>{gemeten} van {dagen} nachten gemeten</span>
        <div className="b-seg" role="tablist" aria-label="Periode">
          <button type="button" role="tab" aria-selected={dagen === 14} onClick={() => setDagen(14)}>2 weken</button>
          <button type="button" role="tab" aria-selected={dagen === 90} onClick={() => setDagen(90)}>3 mnd</button>
        </div>
      </div>
      <p className="b-noot">Gestippeld = je gemiddelde van de 14 dagen ervoor, zoals in de brief.{def.soort ? '' : ' Brede lijn = 7-daags gemiddelde.'} Tik op de grafiek voor een dag.</p>

      <h3 className="b-sectie">Alle cijfers</h3>
      <Rij l="Slaap" s={g.slaap != null ? `gem. ${hm(g.slaap)}${af.slaap.tekst ? ` · ${af.slaap.tekst}` : ''}` : null} w={h.slaap_min != null ? hm(h.slaap_min) : '–'} toon={af.slaap.toon} />
      <Rij l="HRV" s={g.hrv != null ? `gem. ${komma(g.hrv)}${af.hrv.tekst ? ` · ${af.hrv.tekst}` : ''}` : null} w={h.hrv != null ? `${h.hrv} ms` : '–'} toon={af.hrv.toon} />
      <Rij l="Readiness" s={g.readiness != null ? `gem. ${Math.round(g.readiness)}` : null} w={h.readiness != null ? `${h.readiness}` : '–'} toon={af.readiness.toon} />
      <Rij l="Slaapscore" s={h.slaapscore_band ?? (g.slaapscore != null ? `gem. ${Math.round(g.slaapscore)}` : null)} w={h.slaapscore != null ? `${h.slaapscore}` : '–'} />
      <Rij l="Rusthartslag" s={g.rhr != null ? `laagste · gem. ${komma(g.rhr)}${af.rhr.tekst ? ` · ${af.rhr.tekst}` : ''}` : 'laagste'} w={h.rusthartslag != null ? `${h.rusthartslag} bpm` : '–'} toon={af.rhr.toon} />
      <Rij l="Temperatuur" s="afwijking van normaal" w={h.temp != null ? `${h.temp > 0 ? '+' : h.temp < 0 ? '−' : ''}${komma(Math.abs(h.temp))}°` : '–'} toon={af.temp.toon} />

      {(h.diep_min != null || h.rem_min != null) && (
        <>
          <h3 className="b-sectie">Slaapfases</h3>
          <Rij l="Diep" w={`${fase(h.diep_min)}${pct(h.diep_min)}`} />
          <Rij l="REM" w={`${fase(h.rem_min)}${pct(h.rem_min)}`} />
          <Rij l="Licht" w={`${fase(h.licht_min)}${pct(h.licht_min)}`} />
          <Rij l="Wakker in bed" w={fase(h.wakker_min)} />
          {h.efficientie != null && <Rij l="Efficiëntie" s="geslapen van de tijd in bed" w={`${h.efficientie}%`} />}
        </>
      )}

      <p className="b-noot">Readiness telt ook je activiteit van de dag ervoor mee. Je draagt de ring alleen 's nachts, dus bij jou zeggen HRV en slaapduur meer dan readiness.</p>
    </Sheet>
  )
}

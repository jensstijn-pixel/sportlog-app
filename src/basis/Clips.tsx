import { useEffect, useRef, useState } from 'react'
import type { ClipMoment, ClipPlatform, ClipStatus, ClipWeek } from '../types'
import { vandaagISO } from '../lib/datum'
import { korteDag, langeDag } from '../dashboard/model'
import { Sheet } from './Sheet'

/** Clips (sinds 30 nov 2026): het postschema van /clipweek. De Mac schrijft clips/week.json, de app
 *  bewaart de vinkjes in clips/status.json. Views tellen op Clippers pas vanaf het indienen, dus: posten
 *  op het moment zelf en direct indienen. De video's zelf staan in iCloud Drive › Clips. */

export type ClipVink = Omit<ClipStatus, 'bijgewerkt'>
const LEEG: ClipVink = { tiktok: false, instagram: false, youtube: false, ingediend: false }
const NAAM: Record<ClipPlatform, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' }
const KORT: Record<ClipPlatform, string> = { tiktok: 'TT', instagram: 'IG', youtube: 'YT' }

const vinkVan = (status: Record<string, ClipStatus>, id: string): ClipVink => {
  const s = status[id]
  return s ? { tiktok: !!s.tiktok, instagram: !!s.instagram, youtube: !!s.youtube, ingediend: !!s.ingediend } : LEEG
}
const isKlaar = (m: ClipMoment, v: ClipVink) => v.ingediend && m.platforms.every((p) => v[p.platform])
const sorteer = (a: ClipMoment, b: ClipMoment) => `${a.datum} ${a.tijd}`.localeCompare(`${b.datum} ${b.tijd}`)

/** Alleen een tab als er vandaag of later nog een moment staat. */
export function heeftClips(week: ClipWeek | null): boolean {
  const vandaag = vandaagISO()
  return !!week?.momenten?.some((m) => m.datum >= vandaag)
}

export function ClipsTab({ week, status, onOpen }: {
  week: ClipWeek | null
  status: Record<string, ClipStatus>
  onOpen: (m: ClipMoment) => void
}) {
  const vandaag = vandaagISO()
  const alle = [...(week?.momenten ?? [])].filter((m) => m && m.id && m.datum).sort(sorteer)
  const nu = alle.filter((m) => m.datum === vandaag)
  const later = alle.filter((m) => m.datum > vandaag)
  const volgende = nu.find((m) => !isKlaar(m, vinkVan(status, m.id)))
  const klaarNu = nu.filter((m) => isKlaar(m, vinkVan(status, m.id))).length

  const perDag = later.reduce<Record<string, ClipMoment[]>>((acc, m) => ((acc[m.datum] ??= []).push(m), acc), {})
  const [openDag, setOpenDag] = useState<string | null>(null)

  return (
    <div className="b-pagina">
      <header className="b-kop">
        <p>{langeDag(vandaag)}</p>
        <h1>Clips</h1>
      </header>

      <section className="b-taken">
        <div className="b-h"><h2>Vandaag</h2><span>{nu.length ? `${klaarNu}/${nu.length}` : ''}</span></div>
        {!nu.length && (
          <p className="b-leeg">Vandaag geen clips.{later[0] ? ` Volgende: ${korteDag(later[0].datum)} om ${later[0].tijd}.` : ''}</p>
        )}
        {nu.map((m) => (
          <ClipKaart key={m.id} m={m} v={vinkVan(status, m.id)} volgende={m.id === volgende?.id} onOpen={() => onOpen(m)} />
        ))}
        {nu.length > 0 && <p className="b-hint" style={{ paddingLeft: 0 }}>Post op het moment zelf en dien direct in: views tellen pas vanaf het indienen.</p>}
      </section>

      {Object.keys(perDag).length > 0 && (
        <section className="b-taken">
          <div className="b-h"><h2>Deze week</h2></div>
          {Object.entries(perDag).map(([dag, lijst]) => {
            const open = openDag === dag
            const af = lijst.filter((m) => isKlaar(m, vinkVan(status, m.id))).length
            return (
              <div key={dag} className="b-clipdag">
                <button type="button" className="b-rij" aria-expanded={open} onClick={() => setOpenDag(open ? null : dag)}>
                  <span className="tekst"><b>{korteDag(dag)}</b>
                    <small>{lijst.map((m) => m.tijd).join(' · ')} · {lijst.length} {lijst.length === 1 ? 'clip' : 'clips'}{af ? ` · ${af} klaar` : ''}</small>
                  </span>
                  <svg className={`b-chev ${open ? 'open' : ''}`} viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 1.5L6.5 7l-5 5.5" /></svg>
                </button>
                {open && <div className="b-clipdag-lijst">
                  {lijst.map((m) => <ClipKaart key={m.id} m={m} v={vinkVan(status, m.id)} compact onOpen={() => onOpen(m)} />)}
                </div>}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

function Bolletjes({ m, v }: { m: ClipMoment; v: ClipVink }) {
  return (
    <span className="b-bollen" aria-label={`${m.platforms.filter((p) => v[p.platform]).length} van ${m.platforms.length} gepost${v.ingediend ? ', ingediend' : ''}`}>
      {m.platforms.map((p) => <i key={p.platform} data-aan={v[p.platform]}>{KORT[p.platform]}</i>)}
      <i data-aan={v.ingediend} className="ind">✓</i>
    </span>
  )
}

function ClipKaart({ m, v, volgende, compact, onOpen }: { m: ClipMoment; v: ClipVink; volgende?: boolean; compact?: boolean; onOpen: () => void }) {
  const klaar = isKlaar(m, v)
  return (
    <button type="button" className={`b-clip ${compact ? 'compact' : ''}`} data-klaar={klaar} data-volgende={!!volgende} onClick={onOpen}>
      <span className="tijd">{m.tijd}</span>
      <span className="tekst">
        {volgende && <small className="nu">Volgende</small>}
        <b>{m.titel}</b>
        <small>{m.campagne}{m.duur ? ` · ${Math.round(m.duur)} s` : ''}</small>
        <Bolletjes m={m} v={v} />
      </span>
    </button>
  )
}

/* ───────────────────────── Sheet ───────────────────────── */

async function kopieer(tekst: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(tekst)
    return true
  } catch {
    // Oudere Safari of geen toestemming: via een onzichtbaar tekstvak.
    const t = document.createElement('textarea')
    t.value = tekst
    t.setAttribute('readonly', '')
    t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
    document.body.appendChild(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

function KopieerKnop({ tekst, label = 'Kopieer' }: { tekst: string; label?: string }) {
  const [ok, setOk] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <button type="button" className="b-kopieer" data-ok={ok} onClick={async () => {
      if (await kopieer(tekst)) {
        setOk(true)
        navigator.vibrate?.(8)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setOk(false), 1600)
      }
    }}>
      {ok ? 'Gekopieerd' : label}
    </button>
  )
}

function Vink({ aan, label, onZet }: { aan: boolean; label: string; onZet: () => void }) {
  return (
    <button type="button" className="b-clipvink" data-klaar={aan} aria-pressed={aan} onClick={onZet}>
      <span className="b-vak"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.4l3 3 6-6.6" /></svg></span>
      {label}
    </button>
  )
}

export function ClipSheet({ m, status, onVink, onDicht }: {
  m: ClipMoment
  status: Record<string, ClipStatus>
  onVink: (id: string, v: ClipVink) => void
  onDicht: () => void
}) {
  const v = vinkVan(status, m.id)
  const zet = (x: Partial<ClipVink>) => onVink(m.id, { ...v, ...x })
  return (
    <Sheet titel={`${korteDag(m.datum)} · ${m.tijd}`} vol onDicht={onDicht}>
      <p className="b-cliptitel">{m.titel}</p>
      <p className="b-noot" style={{ marginTop: 2 }}>{m.campagne}{m.duur ? ` · ${Math.round(m.duur)} s` : ''}</p>

      <div className="b-clipbestand">
        <b>{m.bestand}</b>
        <small>iCloud Drive › Clips › {m.map}</small>
      </div>

      {m.platforms.map((p) => (
        <div key={p.platform} className="b-clipplat">
          <div className="kop">
            <h4>{NAAM[p.platform]}</h4>
            <KopieerKnop tekst={`${p.caption.trim()}\n${p.tag}`.trim()} />
          </div>
          {p.platform === 'youtube' && p.titel && (
            <div className="b-clipyt">
              <span><small>Titel</small>{p.titel}</span>
              <KopieerKnop tekst={p.titel} label="Kopieer titel" />
            </div>
          )}
          <p className="b-caption">{p.caption.trim()}{p.tag ? <><br /><span className="tag">{p.tag}</span></> : null}</p>
          <Vink aan={v[p.platform]} label={`Gepost op ${NAAM[p.platform]}`} onZet={() => zet({ [p.platform]: !v[p.platform] })} />
        </div>
      ))}

      <a className="b-knop" href={m.indienUrl} target="_blank" rel="noopener noreferrer" style={{ marginTop: 26, display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
        Indienen op Clippers
      </a>
      <div style={{ marginTop: 6 }}>
        <Vink aan={v.ingediend} label="Ingediend op Clippers" onZet={() => zet({ ingediend: !v.ingediend })} />
      </div>
      <p className="b-noot">Tik bij "Submit video" de clips aan op elk gekoppeld account en stuur ze in één keer in.</p>
    </Sheet>
  )
}

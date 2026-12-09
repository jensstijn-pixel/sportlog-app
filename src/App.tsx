import { useCallback, useEffect, useState } from 'react'
import type { Gewicht as GewichtType, Herstel as HerstelType, Notitie, Schermtijd as SchermtijdType, Taak, VrijMoment } from './types'
import { bewaarGewicht, bewaarHerstel, bewaarSchermtijd, bewaarTaak, bewaarVrij, nieuwId, opslag } from './lib/opslag'
import {
  haalBijVanRepo,
  haalTerug,
  syncGewicht,
  syncHerstel,
  syncPosten,
  syncSchermtijd,
  syncTaken,
  syncVrij,
  syncWachtrij,
  syncMeppie,
} from './lib/github'
import { nuISO } from './lib/datum'
import { bouwModel } from './dashboard/model'
import { Basis } from './basis/Basis'

/** Sinds 29 nov 2026: de basisversie (src/basis) is de schil: Vandaag + Taken. Het dashboard van 11 nov
 *  (src/dashboard) wordt niet meer getoond; model.ts en de instellingenpagina worden nog gebruikt.
 *  Sync en opslag zijn ongewijzigd. */

/** Alles wat nog naar GitHub moet, over alle wachtrijen heen. */
function aantalWachtend(): number {
  return (
    opslag.wachtrij().length +
    opslag.takenWachtrij().length +
    opslag.herstelWachtrij().length +
    opslag.schermtijdWachtrij().length +
    opslag.gewichtWachtrij().length +
    opslag.postenWachtrij().length +
    opslag.meppieWachtrij().length +
    opslag.vrijWachtrij().length
  )
}

export default function App() {
  const [notities, setNotities] = useState<Notitie[]>(() => opslag.notities())
  const [taken, setTaken] = useState<Taak[]>(() => opslag.taken())
  const [herstel, setHerstel] = useState<Record<string, HerstelType>>(() => opslag.herstel())
  const [schermtijd, setSchermtijd] = useState<Record<string, SchermtijdType>>(() =>
    opslag.schermtijd(),
  )
  const [gewicht, setGewicht] = useState<Record<string, GewichtType>>(() => opslag.gewicht())
  const [vrij, setVrij] = useState<VrijMoment[]>(() => opslag.vrij())
  const [, setWachtend] = useState(() => aantalWachtend())
  const [syncBezig, setSyncBezig] = useState(false)
  const [syncFout, setSyncFout] = useState<string | undefined>()
  // Na een sync opnieuw renderen, zodat het model de nieuwe brief/verrijking uit opslag leest. Bewust géén `key`
  // op <Basis>: dat bouwde alles opnieuw op en sprong terug naar Vandaag met een dicht paneel (Jens, 29-11).
  const [, setAfgeleid] = useState(0)

  const synchroniseer = useCallback(async () => {
    if (!opslag.instellingen().token) {
      setWachtend(aantalWachtend())
      return
    }
    setSyncBezig(true)
    const uitkomsten = [
      await syncWachtrij(),
      await syncTaken(),
      await syncHerstel(),
      await syncSchermtijd(),
      await syncGewicht(),
      await syncPosten(),
      await syncMeppie(),
      await syncVrij(),
    ]
    setWachtend(aantalWachtend())
    let fout = uitkomsten.find((r) => r.fout)?.fout
    try {
      await haalTerug()
      // Wat het andere toestel (telefoon/laptop) invulde, sinds 11 nov 2026.
      if (await haalBijVanRepo()) {
        setNotities(opslag.notities())
        setTaken(opslag.taken())
        setHerstel(opslag.herstel())
        setSchermtijd(opslag.schermtijd())
        setGewicht(opslag.gewicht())
        setVrij(opslag.vrij())
      }
      setAfgeleid((n) => n + 1)
    } catch (e) {
      // Terughalen is bijvangst: een mislukking mag het opslaan niet raken, maar je moet hem wel zien.
      fout ??= e instanceof Error ? e.message : 'Ophalen uit de repo mislukt.'
    }
    setSyncFout(fout)
    opslag.zetLaatsteSync({ op: nuISO(), fout })
    setSyncBezig(false)
  }, [])

  useEffect(() => {
    void synchroniseer()
    const bijOnline = () => void synchroniseer()
    const bijZichtbaar = () => document.visibilityState === 'visible' && void synchroniseer()
    window.addEventListener('online', bijOnline)
    document.addEventListener('visibilitychange', bijZichtbaar)
    return () => {
      window.removeEventListener('online', bijOnline)
      document.removeEventListener('visibilitychange', bijZichtbaar)
    }
  }, [synchroniseer])

  function taakToevoegen(tekst: string) {
    const nu = nuISO()
    setTaken(bewaarTaak({ id: nieuwId(), tekst, gemaakt: nu, klaar: false, bijgewerkt: nu }))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  function taakAfvinken(taak: Taak, klaar: boolean) {
    const nu = nuISO()
    setTaken(bewaarTaak({ ...taak, klaar, klaarOp: klaar ? nu : undefined, bijgewerkt: nu }))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  function taakBewaren(taak: Taak) {
    setTaken(bewaarTaak(taak))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  /** Vrij moment aantikken (sinds 9 dec 2026). Hoort bij vandaag. */
  function vrijErbij() {
    const nu = nuISO()
    setVrij(bewaarVrij({ id: nieuwId(), datum: nu.slice(0, 10), gemaakt: nu, bijgewerkt: nu }))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  /** Per ongeluk aangetikt: weghalen. Het bestand blijft, met verwijderd = true (de laptop ziet het dan ook). */
  function vrijWeg(m: VrijMoment) {
    setVrij(bewaarVrij({ ...m, verwijderd: true, bijgewerkt: nuISO() }))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  /** Uit het invulpaneel: wat je aanraakte in één keer bewaren en één keer syncen. */
  function invulBewaren(w: { herstel?: HerstelType; gewicht?: GewichtType; schermtijd?: SchermtijdType }) {
    if (w.herstel) setHerstel(bewaarHerstel(w.herstel))
    if (w.gewicht) setGewicht(bewaarGewicht(w.gewicht))
    if (w.schermtijd) setSchermtijd(bewaarSchermtijd(w.schermtijd))
    setWachtend(aantalWachtend())
    void synchroniseer()
  }

  const model = bouwModel({
    brief: opslag.brief(),
    herstel,
    gewicht,
    schermtijd,
    taken,
    verrijking: opslag.verrijking(),
    dataset: opslag.dataset(),
    bregje: opslag.bregje(),
    rapport: opslag.rapport(),
    notities,
    geldWeek: opslag.geldWeek(),
  })

  return (
    <Basis
      m={model}
      taken={taken}
      herstel={herstel}
      gewicht={gewicht}
      schermtijd={schermtijd}
      syncFout={syncFout}
      syncBezig={syncBezig}
      gekoppeld={!!opslag.instellingen().token}
      onSync={() => void synchroniseer()}
      onGewijzigd={() => {
        setNotities(opslag.notities())
        setTaken(opslag.taken())
        setHerstel(opslag.herstel())
        setSchermtijd(opslag.schermtijd())
        setGewicht(opslag.gewicht())
        void synchroniseer()
      }}
      onInvulBewaar={invulBewaren}
      onAfvinken={taakAfvinken}
      onToevoegen={taakToevoegen}
      onTaakBewaar={taakBewaren}
      eten={opslag.eten()}
      vrij={vrij}
      onVrijErbij={vrijErbij}
      onVrijWeg={vrijWeg}
    />
  )
}

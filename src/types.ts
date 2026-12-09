export type NotitieType = 'krachttraining' | 'hardlopen' | 'anders'

/** Snelle vlaggen: dit zijn de dingen die zó vaak terugkomen dat je ze niet
 *  wil hoeven uittypen, én die de ochtendbrief deterministisch kan gebruiken
 *  (ook als de AI-stap zou falen). */
export type Chip = 'tijdsnood' | 'pijn' | 'mindere-dag' | 'topdag'

export const CHIP_LABELS: Record<Chip, string> = {
  tijdsnood: 'Tijdsnood',
  pijn: 'Pijntje',
  'mindere-dag': 'Mindere dag',
  topdag: 'Topdag',
}

export const TYPE_LABELS: Record<NotitieType, string> = {
  krachttraining: 'Krachttraining',
  hardlopen: 'Hardlopen',
  anders: 'Anders',
}

export interface Notitie {
  id: string
  /** YYYY-MM-DD */
  datum: string
  /** ISO 8601 met tijdzone, moment van eerste opslaan */
  tijdstip: string
  type: NotitieType
  /** null = de Mac vult 'm aan uit Hevy */
  duurMinuten: number | null
  /** 1–5 */
  energie: number
  titel?: string
  tekst: string
  chips: Chip[]
  bijgewerkt: string
}

/** Wat de AI-stap op de Mac van een notitie maakte (signalen/<id>.json). */
export interface Signaal {
  notitie_id: string
  datum: string
  samenvatting: string
  vlaggen: {
    oefening: string | null
    soort: string
    reden?: string
    uitsluiten_van_progressie?: boolean
    actie?: string
  }[]
  verwerkt_op?: string
}

/** Weekoverzicht, geschreven door de Mac (overzicht/week-JJJJ-WW.json). */
export interface Weekoverzicht {
  week: number
  jaar: number
  van: string
  tot: string
  samenvatting: string
  gegenereerd_op?: string
  /** Antwoorden op vragen die vanuit de app gesteld zijn. */
  antwoorden?: { vraag: string; antwoord: string; op: string }[]
}

/** Vraag die de ochtendbrief aan Jens stelt (vraag/open.json). */
export interface OpenVraag {
  vraag: string
  gesteld_op: string
  /** Waar de vraag over gaat, puur ter herkenning. */
  context?: string
}

/** De cijfers die je 's ochtends uit de Oura-app overneemt.
 *
 *  Tijdelijk handwerk: zodra de API-koppeling werkt levert die exact dezelfde
 *  velden aan, en verandert er verder niets aan de brief of de duiding.
 *  Alles behalve de datum mag ontbreken — een half ingevulde dag is nuttiger
 *  dan een lege. */
export interface Herstel {
  /** YYYY-MM-DD, de dag waarop je wakker werd */
  datum: string
  /** Slaap → Total sleep, in minuten */
  slaapMinuten: number | null
  /** Slaap-score (0–100) */
  slaapScore: number | null
  /** Readiness-score (0–100) */
  readiness: number | null
  /** Average HRV in ms */
  hrv: number | null
  /** Lowest resting heart rate */
  rusthartslag: number | null
  /** Body temperature, afwijking in °C (mag negatief) */
  tempAfwijking: number | null
  bijgewerkt: string
}

/** Apps waarvan de tijd níét als schermtijd telt.
 *
 *  **Alleen Flitsmeister, en dat is met opzet.** Screen Time telt elke app apart,
 *  ook als ze tegelijk draaien. In de auto staat Flitsmeister non-stop aan terwijl
 *  Spotify speelt en Kaarten open is — dezelfde minuten worden dan drie keer
 *  geteld. Bij elkaar optellen levert daardoor méér aftrek op dan er totale
 *  schermtijd is (gemeten 10 aug 2026: 2u54 + 1u40 + 1u11 op een kleiner totaal).
 *
 *  Flitsmeister staat de hele rit aan en is dus de omhullende: zijn tijd ís de
 *  autotijd. Spotify en Kaarten vallen daarbinnen en hoeven er niet bij.
 *
 *  Komt er ooit een app bij, dan telt de berekening hieronder de **hoogste**, niet
 *  de som — zo kan overlappende tijd nooit dubbel meetellen. De Mac heeft dezelfde
 *  lijst in data/config.json > schermtijd.aftrek_apps; houd ze gelijk. */
export const SCHERMTIJD_APPS = ['Flitsmeister'] as const

/** De schermtijd die je 's ochtends overneemt uit Instellingen → Schermtijd.
 *
 *  Gaat over **gisteren**, niet vandaag: 's ochtends is de dag van vandaag nog
 *  vrijwel leeg, en Apple toont gisteren als afgeronde dag.
 *
 *  Bruto en de aftrekposten worden apart bewaard; netto rekent de Mac uit. Zo
 *  blijft achteraf zichtbaar waar het verschil vandaan kwam, en kun je de
 *  definitie later wijzigen zonder je historie kwijt te raken. */
export interface Schermtijd {
  /** YYYY-MM-DD, de dag waarover de cijfers gaan */
  datum: string
  /** Totale schermtijd volgens Apple, in minuten */
  totaalMinuten: number | null
  /** Per app uit SCHERMTIJD_APPS de tijd in minuten die niet meetelt */
  aftrek: Record<string, number | null>
  bijgewerkt: string
}

/** Netto schermtijd, of null als het totaal ontbreekt.
 *
 *  De **hoogste** aftrekpost telt, niet de som: apps die tegelijk draaien delen
 *  dezelfde minuten, en optellen zou die dubbel aftrekken.
 *
 *  Nooit negatief: als de aftrek het totaal alsnog overstijgt (typefout) is 0
 *  een eerlijker antwoord dan -14. */
export function nettoSchermtijd(s: Schermtijd | undefined): number | null {
  if (!s || s.totaalMinuten == null) return null
  const af = Math.max(0, ...Object.values(s.aftrek ?? {}).map((m) => m ?? 0))
  return Math.max(0, s.totaalMinuten - af)
}

/** Ochtendgewicht, voor de cut vanaf 29 sep 2026.
 *
 *  Eén meting per dag: 's ochtends, na het toilet, vóór eten en drinken. Een
 *  losse dag schommelt makkelijk een kilo door vocht en zout; alleen het
 *  gemiddelde over een week zegt iets. Die regel (en de bijstelling van de
 *  kcal) rekent de Mac uit gewicht/<datum>.json. */
export interface Gewicht {
  /** YYYY-MM-DD */
  datum: string
  kg: number
  bijgewerkt: string
  /** Op welke weegschaal (sinds 2 nov 2026; de XXL is kapot). Elke weegschaal
   *  weegt net iets anders, dus zo blijft een sprong in de reeks te verklaren.
   *  Ontbreekt bij oudere metingen: die zijn van de XXL. */
  weegschaal?: Weegschaal
}

export type Weegschaal = 'withings-pa' | 'withings-ma'

export const WEEGSCHALEN: { waarde: Weegschaal; label: string }[] = [
  { waarde: 'withings-pa', label: 'Pa' },
  { waarde: 'withings-ma', label: 'Ma' },
]

/** Gemiddelde over de 7 dagen t/m `tot`, en over de 7 dagen daarvoor.
 *
 *  Pas vanaf 3 metingen per venster: met één of twee wegingen is een
 *  "gemiddelde" nog een losse dag. */
export function gewichtGemiddelden(
  alles: Record<string, Gewicht>,
  tot: string,
): { deze: number | null; vorige: number | null } {
  const dag = (iso: string, terug: number) => {
    const d = new Date(`${iso}T12:00:00`)
    d.setDate(d.getDate() - terug)
    return d.toISOString().slice(0, 10)
  }
  const venster = (van: string, t: string) => {
    const kgs = Object.values(alles)
      .filter((g) => g.datum > van && g.datum <= t)
      .map((g) => g.kg)
    return kgs.length >= 3 ? kgs.reduce((a, b) => a + b, 0) / kgs.length : null
  }
  return {
    deze: venster(dag(tot, 7), tot),
    vorige: venster(dag(tot, 14), dag(tot, 7)),
  }
}

export type Categorie = 'prive' | 'project' | 'huis' | 'admin' | 'overig'

export const CATEGORIE_LABELS: Record<Categorie, string> = {
  prive: 'Privé',
  project: 'Project',
  huis: 'Huis',
  admin: 'Admin',
  overig: 'Overig',
}

/** Een losse taak: je dumpt 'm onbewerkt, de Mac verrijkt hem 's ochtends.
 *
 *  Bewust gescheiden van de verrijking (zie Verrijking): de app schrijft
 *  taken/<id>.json, de Mac schrijft taken/verrijking.json. Zo raken ze elkaars
 *  bestanden nooit en kunnen telefoon en Mac tegelijk werken — hetzelfde
 *  principe als notities/ versus signalen/. */
export interface Taak {
  id: string
  tekst: string
  /** ISO 8601, moment van invoeren */
  gemaakt: string
  klaar: boolean
  /** ISO 8601, moment van afvinken */
  klaarOp?: string
  bijgewerkt: string
  // Sinds 11 nov 2026: keuzes van Jens zelf. Die winnen van de verrijking van de Mac.
  /** JJJJ-MM-DD: "vandaag doen" (zelf gepland). */
  gepland?: string | null
  /** Niet kiezen voor een dag, tot Jens het terugzet. */
  later?: boolean
  /** Eigen prioriteit (1 = eerst). */
  prioriteit?: 1 | 2 | 3 | null
  /** Punten binnen de taak, afvinkbaar. Ontstaat uit "1) … 2) …" in de tekst. */
  subtaken?: { tekst: string; klaar: boolean }[]
  /** Verwijderd in de app; de Mac ruimt het bestand op. */
  verwijderd?: boolean
}

/** Wat de Mac van een taak maakte (taken/verrijking.json, per taak-id). */
export interface Verrijking {
  categorie: Categorie
  /** 1 = eerst doen, 3 = mag wachten */
  prioriteit: 1 | 2 | 3
  /** Waarom deze prioriteit — zodat het geen black box is. */
  toelichting?: string
  /** YYYY-MM-DD: de dag waarop hij in de ochtendbrief staat. */
  gepland?: string
  verwerkt_op?: string
}

/** Alles wat het Tracking-scherm tekent. De Mac rekent het uit
 *  (scripts/tracking.py); de telefoon tekent alleen. */
export interface HerstelPunt {
  datum: string
  hrv: number | null
  slaap_min: number | null
  slaapscore: number | null
  rusthartslag: number | null
  readiness: number | null
  temp: number | null
  /** Sinds de Oura API (7 dec 2026); ontbreken bij handmatig ingevulde dagen. */
  slaapscore_band?: string | null
  naar_bed?: string | null
  opgestaan?: string | null
  diep_min?: number | null
  rem_min?: number | null
  licht_min?: number | null
  wakker_min?: number | null
  efficientie?: number | null
}

/** De laatste nacht met de duiding van de Mac (oura.py): dezelfde reflectie en signalen als de brief.
 *  Staat `datum` niet op vandaag, dan heeft de ring nog niet gesynct of is hij niet gedragen. */
export interface Nacht {
  datum: string
  reflectie: string | null
  signalen: { sleutel: string; ernst: number; tekst: string }[]
  /** 14-daags gemiddelde vóór vandaag (zelfde maatstaf als de brief). */
  gemiddelde: { hrv: number | null; slaap_min: number | null; readiness: number | null; slaapscore: number | null; rusthartslag: number | null }
}

export interface OefeningPunt {
  datum: string
  e1rm: number | null
  volume: number
  top_gewicht: number
  top_reps: number
  sets: number
  vlag: string | null
}

export interface SessiePunt {
  datum: string
  volume: number
  oefeningen: number
  titel: string | null
  duur_min: number | null
  energie: number | null
}

export interface Samenhang {
  n: number
  min_nodig: number
  betrouwbaar: boolean
  conclusie: string | null
  vergelijking: {
    op: string
    n_per_groep: number
    laag_grens: number
    hoog_grens: number
    volume_laag: number
    volume_hoog: number
    verschil_pct: number
  } | null
  correlaties: Record<string, number | null> | null
}

export interface Dataset {
  bijgewerkt: string
  vanaf: string
  herstel_bron?: string | null
  herstel: HerstelPunt[]
  nacht?: Nacht | null
  oefeningen: Record<string, OefeningPunt[]>
  sessies: SessiePunt[]
  samenhang: Samenhang
  /** Sinds 25 sep 2026: uitgaven en inkomen per week (maandag = datum) uit het
   *  ABN-afschrift, in centen. Alleen volledige weken. */
  geld_weken?: { datum: string; uit: number; in: number }[]
  /** Sinds 11 nov 2026: korte reflectie per oefening (laatste 8 weken), door tracking.py. */
  oefening_reflectie?: Record<string, { tekst: string; pct: number | null }>
  /** Sinds 11 nov 2026: welke oefeningen er nu per trainingsdag in het schema staan. */
  schema_dagen?: Record<string, { titel: string; oefeningen: string[] }>
}

/** Een geldpost: een uitgave of een inkomst, met jouw eigen uitleg erbij.
 *
 *  Alleen privé geld. Zakelijk loopt via Moneybird en hoort hier niet in
 *  (besluit Jens, 7 sep 2026), dus er is bewust géén zakelijk-privé-schakelaar.
 *
 *  Het bedrag staat in **hele centen** en is altijd positief; `richting` bepaalt
 *  of het eraf of erbij gaat. Centen omdat optellen met kommagetallen scheve
 *  totalen geeft (0,1 + 0,2 wordt niet precies 0,3), en een maandtotaal dat
 *  één cent afwijkt kost meer vertrouwen dan het waard is. */
export type Richting = 'af' | 'bij'

export interface Post {
  id: string
  /** JJJJ-MM-DD: de dag waarop het geld ging, niet per se de dag van invoeren. */
  datum: string
  /** ISO 8601 met tijdzone, moment van eerste opslaan. */
  tijdstip: string
  /** Positief, in centen. 12,50 euro is 1250. */
  bedragCent: number
  richting: Richting
  /** Wat het was en waarvoor, in Jens' eigen woorden. Dit is de kern: geen
   *  boekhoudpakket weet dat die 40 euro materiaal voor PT was. */
  tekst: string
  bijgewerkt: string
}

/** Wat de Mac van de posten maakte (financien/duiding.json). Puur terugkoppeling
 *  naar de app; de app rekent zijn eigen totalen en heeft dit niet nodig. */
export interface FinancienDuiding {
  bijgewerkt: string
  /** Omschrijvingen die maandelijks terugkeren, herkend door de Mac. */
  vaste_lasten: { tekst: string; bedragCent: number; maanden: number }[]
}

/** De ochtendbrief zoals de Mac hem naar de app schrijft (brief/vandaag.json).
 *
 *  Eén bron met de tekstbrief in iCloud: `brief.py` bouwt beide uit dezelfde
 *  modules. Taken en geld zitten er bewust níét in — die haalt de app uit zijn
 *  eigen opslag, want een taak die je om tien uur afvinkt moet meteen weg zijn
 *  en de brief is een momentopname van 07:50. */
export interface BriefSectie {
  id: string
  titel: string
  tekst: string
}

export interface Dagbrief {
  /** JJJJ-MM-DD waar de brief over gaat. */
  datum: string
  gegenereerd_op: string
  /** Naam van de trainingsdag uit het schema, of null op een rustdag. */
  dagnaam: string | null
  /** Volledige titel van de training ("Full Body A"), of null op een rustdag. */
  dagtitel?: string | null
  secties: BriefSectie[]
  /** Sinds 11 nov 2026, op een rustdag: het voorstel voor de volgende training (platte tekst). */
  volgende?: { dagnaam: string; titel: string; tekst: string } | null
  /** Sinds 11 nov 2026: stagnatie (voor de training van vandaag of de volgende) en pijnmeldingen. */
  trainingSignalen?: { soort: 'stagnatie' | 'pijn'; oefening: string | null; tekst: string }[]
}

/* ── Eten (sinds 2 dec 2026): dagsjablonen van de Mac (Bregje-Voeding/scripts/sjabloon.py) ── */

export interface EtenItem {
  /** "08:00"; null = wanneer het uitkomt (eiwitreep). */
  tijd: string | null
  /** ontbijt | koek | lunch_thuis | reep | kwark | thuis | werk */
  soort: string
  wat: string
  omschrijving: string
  kcal: number
  eiwit: number | null
  /** Alleen bij soort 'werk': het nummer van de voorgestelde werkmaaltijd. */
  voorstel?: string
}

export interface EtenDag {
  datum: string
  dag: string
  dagtype: 'avond' | 'mep_avond' | 'dag' | 'vrij'
  label: string
  dienst: string | null
  roosterBekend: boolean
  items: EtenItem[]
  kcal: number
  eiwit: number
  eiwitPlusAvondeten: boolean
}

export interface Werkmaaltijd {
  naam: string
  onderdelen: string[]
  kcal: number
  eiwit: number
}

export interface EtenWeek {
  gemaakt: string
  datum: string
  agendaVers: boolean
  regels: string[]
  maaltijden: Record<string, Werkmaaltijd>
  rotatie: string[]
  dagen: EtenDag[]
  boodschappen: { week: string; vanaf: string; items: { product: string; aantal: string }[]; noot: string } | null
  /** Vrije momenten per week (ma–zo), uit Bregje-Voeding/sjablonen.json. Ontbreekt in oudere bestanden: 2. */
  vrijPerWeek?: number
}

/** Een vrij moment (sinds 9 dec 2026): uit eten, afhaal, lunchen, cake. Er horen er een paar per week bij
 *  het plan; daarna is de volgende maaltijd weer schema. Geen calorieën, alleen een tik.
 *  De app schrijft vrijmomenten/<id>.json; de Mac telt ze in de brief (zondag). */
export interface VrijMoment {
  id: string
  /** YYYY-MM-DD, de dag waar het moment bij hoort */
  datum: string
  /** ISO 8601, moment van aantikken */
  gemaakt: string
  bijgewerkt: string
  /** Per ongeluk aangetikt en weggehaald: telt niet mee. Blijft als bestand staan, zodat het andere toestel het ook ziet. */
  verwijderd?: boolean
}

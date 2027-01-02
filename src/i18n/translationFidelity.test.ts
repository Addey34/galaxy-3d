import { describe, expect, it } from 'vitest';
import { messages } from './allDictionaries';
import { LOCALES, type Locale } from './locales';

// L'anglais COMPLET, démarrage et blocs hors démarrage (lot 52, piste C) : lire le seul
// `dict-en` laisserait les phrases déplacées hors de chaque garde de ce fichier.
const en = messages.en;

/**
 * CE QU'UNE MACHINE PEUT VÉRIFIER D'UNE TRADUCTION — et ce lot en a besoin.
 *
 * Les quatre dictionnaires ont été traduits par Claude au lot 20 et relus par aucun locuteur
 * natif : c'est écrit dans `docs/private/LANGUES_LOT20.md`. Une machine ne sait pas juger une
 * tournure, mais elle sait refuser les trois fautes qui transforment une traduction en
 * AFFIRMATION FAUSSE, et ce sont exactement les pièges P1 à P3 du plan :
 *
 *   - un NOMBRE qui change (« 24 » traduit en « 25 », une décimale déplacée) ;
 *   - un GABARIT `{…}` perdu : l'interpolation ne remplace alors rien, et la phrase affiche
 *     « corps correspondent » sans le compte, ou perd la date entière ;
 *   - un NOM PROPRE ou un sigle traduit : « NASA IMERG » n'est pas un mot commun, et une source
 *     citée sous un autre nom n'est plus une source.
 *
 * Et une quatrième, qui n'est pas une faute de sens mais une faute d'OUBLI : une valeur restée
 * identique à l'anglais parce que personne ne l'a traduite. Elle est interdite sauf déclaration,
 * ce qui force à écrire POURQUOI « Auto » reste « Auto ».
 */

/** Les suites de chiffres d'une chaîne, comparées comme un multiensemble ordonné. */
function digits(value: string): string[] {
  return (value.match(/\d+/g) ?? []).sort();
}

/** Les gabarits d'interpolation, ceux que `t()` remplace. */
function placeholders(value: string): string[] {
  return (value.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
}

/**
 * Ce qui NE se traduit PAS, et qui doit donc se retrouver mot pour mot dans les quatre langues.
 *
 * Deux familles : les noms de produits et d'organisations (une source citée sous un autre nom
 * n'est plus vérifiable), et les noms de jeux de données. Les noms de CORPS n'y sont pas, et
 * c'est la raison d'être de cette liste explicite : « Earth » devient « Terre », « Tierra »,
 * « Terra », donc aucune règle générale sur les majuscules ne pourrait trancher.
 */
const UNTRANSLATABLE = [
  'Galaxy',
  'Ko-fi',
  'Open-Meteo',
  'Astronomy Engine',
  'JPL Horizons',
  'JPL Small-Body Database',
  'NASA',
  'USGS',
  'EONET',
  'IMERG',
  'MERRA-2',
  'ERA5',
  'Voyager 1',
  'V07',
] as const;

/**
 * Les valeurs qui restent IDENTIQUES à l'anglais, avec leur raison. Une par clé, et le test
 * refuse une entrée qui ne servirait plus : une liste d'exceptions qui pourrit est une liste
 * d'exceptions qui couvre autre chose que ce qu'elle dit.
 */
const IDENTICAL_TO_ENGLISH: Record<string, string> = {
  // Les tsunamis et les grands séismes : des noms de lieux écrits pareil.
  'tsunamis.fact.magnitude': '« magnitude » est le même mot',
  'people.place.paris': 'la ville et le pays s’écrivent pareil en français',
  'people.place.lagos': 'la ville et le pays s’écrivent presque partout pareil',
  'sea.pause': '« pause » est le même mot en français',
  'devils.time':
    'une heure et des minutes : l’espagnol les écrit comme l’anglais',
  'lights.now': 'qui, quand, combien : la même mise en forme',
  'lights.period': 'deux années',
  'lights.change': 'deux périodes et une flèche',
  'gravity.plate': 'un lieu et un poids : la même mise en forme',
  'drift.country': 'un pays et un nombre : la même mise en forme',
  'compass.plate': 'une année et une direction : la même mise en forme',
  'forest.area.metric': 'une surface et son unité : la même mise en forme',
  'ozone.now': 'une date et une surface : la même mise en forme',
  'seaice.plate': 'un mois et une étendue : la même mise en forme',
  'warming.plate': 'une année et un écart : la même mise en forme',
  'moonheat.plate': 'un lieu et sa température : la même mise en forme',
  'moonheat.place.apollo-11': 'le nom de la mission est le même',
  'moonheat.place.tycho':
    'le nom du cratère est le même dans les quatre langues',
  'devils.view.wind': 'un jour et une vitesse : la même mise en forme',
  'devils.fact.wind': 'une vitesse et une direction : la même mise en forme',
  'devils.everest': 'le nom est le même dans les quatre langues',
  'launches.pause': '« pause » est le même mot en français',
  'launches.option': 'un nom, un pays et un nombre : la même mise en forme',
  'sea.place.florida': 'la Floride s’écrit pareil en espagnol',
  'sea.place.sunda': 'le nom du pays est le même en espagnol',
  'sea.place.bengal': 'le nom du pays est le même en portugais',
  'eruptions.view.santorini': 'nom de volcan identique',
  'eruptions.view.tambora-1815': 'nom de volcan identique, et une année',
  'eruptions.view.krakatoa-1883': 'nom de volcan identique, et une année',
  'eruptions.view.katmai-1912': 'nom de volcan identique, et une année',
  'eruptions.view.ruiz-1985': 'nom de volcan identique, et une année',
  'eruptions.view.pinatubo-1991': 'nom de volcan identique, et une année',
  'eruptions.view.eyjafjallajokull-2010':
    'nom de volcan identique, et une année',
  'eruptions.view.tonga-2022': 'nom de volcan identique, et une année',
  'tsunamis.view.krakatoa-1883': 'nom de lieu identique, et une année',
  'tsunamis.view.chile-1960': 'nom de lieu identique, et une année',
  'tsunamis.view.alaska-1964': 'nom de lieu identique, et une année',
  'tsunamis.view.tonga-2022': 'nom de lieu identique, et une année',
  'tsunamis.view.shaanxi-1556': 'nom de lieu identique, et une année',
  'tsunamis.view.san-francisco-1906': 'nom de lieu identique, et une année',
  'tsunamis.view.tokyo-1923': 'nom de lieu identique, et une année',
  'tsunamis.view.tangshan-1976': 'nom de lieu identique, et une année',
  'tsunamis.view.sichuan-2008': 'nom de lieu identique, et une année',
  'tsunamis.view.haiti-2010': 'nom de lieu identique, et une année',
  // Les jets des mondes glacés.
  'icejets.label.enceladus': '« Geysers » est le même mot en français',
  'icejets.place.mahilani': 'nom propre de l’UAI',
  'icejets.place.hili': 'nom propre de l’UAI',
  // La Terre d'autrefois : un mot commun, et des noms de lieux écrits pareil.
  'ancient.pause': '« pause » est le même mot en français',
  'ancient.moment': 'un nom et un âge, mis en forme sans mot',
  'plates.place.istanbul': '« Istanbul » s’écrit pareil en français',
  ...Object.fromEntries(
    ['europe', 'australia', 'india', 'siberia', 'china', 'arabia'].map((k) => [
      `ancient.land.${k}`,
      'un nom de terre, écrit pareil dans l’une de ces langues',
    ])
  ),
  // « Le ciel d'un lieu » : coordonnées et rose des vents, les mêmes mots ou les mêmes lettres.
  'lab.trip.tip': 'une date et une vitesse, sans mot',
  'transit.place.paris': '« Paris » s’écrit pareil en français et en portugais',
  'transit.span': 'une durée, avec les symboles des minutes et des secondes',
  'transit.spanH': 'une durée, avec les symboles de ses unités',
  'earthEvents.fireballs.speed': 'une vitesse et son unité, sans mot',
  'lab.sky.lat': '« latitude » est le même mot',
  'lab.sky.lon': '« longitude » est le même mot',
  ...Object.fromEntries(
    ['n', 'ne', 'e', 'se', 's'].map((k) => [
      `lab.sky.short.${k}`,
      'l’initiale d’un point cardinal, la même dans ces langues',
    ])
  ),
  // Un repère de point de Lagrange et le nom de Jupiter, le même dans les deux langues.
  'frontiers.point.jupiter': '« Jupiter » s’écrit pareil en français',
  // Journal de mission : mots communs à l'anglais et au français, et le symbole d'unité « min ».
  'journal.kind.surface-contact': '« contact » est le même mot en français',
  'bi.landing.position': '« position » est le même mot en français',
  'journal.kind.observation': '« observation » est le même mot en français',
  'journal.fact.instrument': '« instrument » est le même mot en français',
  'quakes.hours': 'une durée : des nombres et les symboles h et min',
  'quakes.minutes': '« minutes » est le même mot en français',
  'quakes.name.sized':
    '« magnitude » est le même mot, entre une date et un nombre',
  'quakes.size.mars': '« magnitude » est le même mot, suivi d’un nombre',
  'journal.minutes': 'un nombre et le symbole d’unité « min », rien à traduire',
  // « Destinations » s’écrit pareil en anglais et en français (le menu des destinations de la VR).
  'webxr.menu.title': '« destinations » est le même mot en français',
  // Bornes de légende : un nombre et une unité du SI, rien à traduire.
  'weather.vegetation.hi': '« dense » est le même mot en français',
  // « Transit » est aussi le terme français de la méthode de détection.
  'exo.method.transit': '« transit » est aussi le terme français',
  // « Messier » est le nom propre du catalogue (M 31) : il s’écrit pareil dans les quatre langues.
  'deep.card.messier': '« Messier » est un nom propre, inchangé',
  // « Horizon » s'écrit pareil en anglais et en français (le bouton qui rend le cadrage initial).
  'sky.look.reset': '« horizon » est le même mot en français',
  // Une valeur et l'unité du SI (le kelvin, le degré) : rien à traduire.
  // Transit et phase (GAL-TRANSIT-PHASE-001) : « phase » s'écrit pareil en anglais, français, espagnol (« fase » ailleurs).
  // Mesure du relief (GAL-SURFACE-SCIENCE-001) : « Point A » et « Point B » s'écrivent pareil en anglais et en français.
  'measure.pointA': '« Point A » s’écrit pareil en anglais et en français',
  'measure.pointB': '« Point B » s’écrit pareil en anglais et en français',
  'measure.table.nature': '« Nature » s’écrit pareil en anglais et en français',
  'measure.nature.transition':
    '« transition » s’écrit pareil en anglais et en français',
  'measure.row.delta.detail':
    'deux lettres de point et leurs valeurs : « A: … B: … », rien à traduire',
  // L'explorateur de profils atmosphériques (GAL-ATMOSPHERE-SCIENCE-002).
  'lab.a.axis.altitude':
    '« altitude » s’écrit pareil en anglais, en français et en portugais',
  'lab.a.pause': '« pause » s’écrit pareil en anglais et en français',
  'lab.a.col.nature': '« nature » s’écrit pareil en anglais et en français',
  'lab.a.announce.cmpSample':
    'trois valeurs mises en forme : « nom, altitude, température », sans mot à traduire',
  'lab.a.src.segment':
    'deux valeurs mises en forme : « nature : produit », sans mot à traduire en espagnol et portugais',
  'tr.phase': '« phase » s’écrit pareil en anglais et en français',
  'tr.src': '« source » s’écrit pareil en anglais et en français',
  // Un nombre et une unité (s, min, h, d), identiques dans les langues où l'abréviation l'est.
  'tr.unit.sec': 'nombre + symbole de la seconde',
  'tr.unit.min': 'nombre + symbole de la minute',
  'tr.unit.hour': 'nombre + symbole de l’heure',
  'tr.unit.day': 'nombre + symbole du jour (d en anglais, espagnol, portugais)',
  'speed.tick.day': 'symbole du jour (d en anglais, espagnol, portugais)',
  // Un jour julien, un référentiel et une incertitude : la phrase n'a pas de mot à traduire.
  'tr.t0Value':
    'JD + référentiel + incertitude, sans mot à traduire en es et pt-BR',
  'tr.eventRef':
    'étiquette + date UTC + incertitude, sans mot à traduire en es et pt-BR',
  'sx.unit.kelvin': 'symbole du kelvin, unité du SI',
  'sx.unit.degrees': 'symbole du degré, identique partout',
  // « Constellation » s’écrit pareil en anglais et en français.
  'deep.card.constellation':
    '« constellation » s’écrit pareil en anglais et en français',
  // « Provenance » s’écrit pareil en anglais et en français.
  'craft.provenance': '« provenance » s’écrit pareil en anglais et en français',
  // Intitulé de crédit : « satellites » s’écrit pareil en anglais et en français.
  'credits.satellites':
    '« Satellites » s’écrit pareil en anglais et en français',
  'weather.humidityModel.lo': 'nombre + unité SI',
  // Fiche d’un satellite : un nombre et une unité du SI, rien à traduire.
  'sat.minutes': 'nombre + unité (min), identique dans les quatre langues',
  'sat.km': 'nombre + unité SI',
  'sat.kmPerS': 'nombre + unité SI',
  // Visite du voisinage : un nombre et une unité du SI, rien à traduire.
  'sv.visit.fact.rvValue': 'nombre + unité SI',
  // Inspecteur météo : abréviations et noms qui s'écrivent pareil dans la langue.
  'inspect.lat': '« Latitude » s’écrit pareil en anglais et en français',
  'inspect.lon': '« Longitude » s’écrit pareil en anglais et en portugais',
  'inspect.meta.source': '« Source » s’écrit pareil en anglais et en français',
  'inspect.meta.nature': '« Nature » s’écrit pareil en anglais et en français',
  'inspect.dir.N':
    'point cardinal « N » : même lettre en anglais, français, espagnol et portugais',
  'inspect.dir.NE':
    'point cardinal « NE » : même sigle dans les quatre langues',
  'inspect.dir.E':
    'point cardinal « E » : même lettre en anglais, français et espagnol',
  'inspect.dir.SE':
    'point cardinal « SE » : même sigle dans les quatre langues',
  'inspect.dir.S': 'point cardinal « S » : même lettre dans les quatre langues',
  'weather.humidityModel.hi': 'nombre + unité SI',
  // Noms de villes : le nom français, espagnol ou portugais est celui de l'anglais.
  'bi.cities.name.lyon-bdtopo':
    '« Lyon » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.marseille-bdtopo':
    '« Marseille » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.toulouse-bdtopo':
    '« Toulouse » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.nice-bdtopo':
    '« Nice » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.bordeaux-bdtopo':
    '« Bordeaux » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.lille-bdtopo':
    '« Lille » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.nantes-bdtopo':
    '« Nantes » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.strasbourg-bdtopo':
    '« Strasbourg » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.montpellier-bdtopo':
    '« Montpellier » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.rennes-bdtopo':
    '« Rennes » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.grenoble-bdtopo':
    '« Grenoble » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.toulon-bdtopo':
    '« Toulon » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.dijon-bdtopo':
    '« Dijon » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.angers-bdtopo':
    '« Angers » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.reims-bdtopo':
    '« Reims » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.nimes-bdtopo':
    '« Nîmes » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.saintetienne-bdtopo':
    '« Saint-Étienne » s’écrit pareil en anglais et dans la langue concernée',
  'bi.cities.name.newyork-opendata':
    '« New York » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.chicago-overture':
    '« Chicago » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.tokyo-plateau': 'nom propre de ville, identique',
  'bi.cities.name.osaka-plateau': 'nom propre de ville, identique',
  'bi.cities.name.kyoto-plateau': 'nom propre de ville, identique',
  'bi.cities.name.munich-lod2': 'nom propre de ville, identique',
  'bi.cities.name.cologne-lod2': 'nom propre de ville, identique',
  'bi.cities.name.sanfrancisco-datasf': 'nom propre de ville, identique',
  'bi.cities.name.boston-bpda': 'nom propre de ville, identique',
  'bi.cities.name.toronto-massing': 'nom propre de ville, identique',
  'bi.cities.name.buenosaires-tejido': 'nom propre de ville, identique',
  'bi.cities.name.melbourne-footprints': 'nom propre de ville, identique',
  'bi.cities.name.losangeles-overture': 'nom propre de ville, identique',
  'bi.cities.name.miami-overture': 'nom propre de ville, identique',
  'bi.cities.name.seattle-overture': 'nom propre de ville, identique',
  'bi.cities.name.lasvegas-overture': 'nom propre de ville, identique',
  'bi.cities.name.saopaulo-overture': 'nom propre de ville, identique',
  'bi.cities.name.stockholm-overture': 'nom propre de ville, identique',
  'bi.cities.name.prague-overture': 'nom propre de ville, identique',
  'bi.cities.name.oslo-overture': 'nom propre de ville, identique',
  'bi.cities.name.sydney-overture':
    '« Sydney » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.amsterdam-3dbag':
    '« Amsterdam » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.rotterdam-3dbag':
    '« Rotterdam » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.utrecht-3dbag':
    '« Utrecht » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.eindhoven-3dbag':
    '« Eindhoven » s’écrit pareil en anglais et dans les langues concernées',
  'bi.cities.name.paris-bdtopo':
    '« Paris » s’écrit pareil en anglais, français et portugais',
  'bi.cities.name.berlin-lod2':
    '« Berlin » s’écrit pareil en anglais et en français',
  'bi.cities.name.nairobi-overture':
    '« Nairobi » s’écrit pareil en anglais, français et espagnol',
  // Noms propres et abréviations partagées.
  'credits.models.list':
    'noms de missions et d’organismes, sans mot à traduire',
  'position.source.astronomy-engine': 'nom du logiciel',
  'quality.auto': '« Auto » s’écrit pareil dans les quatre langues',
  // Titres de groupe de la recherche (lot 47) : le mot français est celui de l'anglais.
  'search.group.mission':
    '« Missions » s’écrit pareil en français et en anglais',
  'search.group.instrument':
    '« Instruments » s’écrit pareil en français et en anglais',
  'search.group.contact':
    '« Contacts » s’écrit pareil en français et en anglais',
  'search.group.perijove':
    '« Perijoves » s’écrit pareil en anglais, en espagnol et en portugais',
  'mode.educ': 'abréviation, identique en espagnol et en portugais',
  'mode.explo': 'abréviation, identique dans les quatre langues',
  'time.histEra': 'le mot « era » est le même en espagnol et en portugais',
  'help.tip.mode.key': 'reprend les deux abréviations ci-dessus',
  // Touches de raccourci : le caractère gravé sur la touche, le même dans les quatre langues.
  'help.shortcut.search.key': 'la touche « / »',
  'help.shortcut.today.key': 'la touche « T »',
  'help.shortcut.fullscreen.key': 'la touche « F »',
  'help.shortcut.mode.key': 'la touche « M »',
  'help.shortcut.help.key': 'la touche « ? »',
  // Mots savants identiques d'une langue romane à l'autre.
  'events.kind.penumbral': 'même mot en espagnol et en portugais',
  'events.kind.total': 'même mot en espagnol et en portugais',
  'credits.textures': 'même mot en français',
  'credits.sources': 'même mot en français',
  'bi.sources': 'même mot en français',
  'bi.ring.sources': 'même mot en français',
  'bi.missions.label': 'même mot en français',
  'bi.instruments.label': 'même mot en français',
  'bi.source': 'même mot en français',
  'tours.pause': 'même mot en français',
  'weather.precip.legendHi': 'même mot en français',
  // Unités et suffixes : décidés une fois, cf. `dict-es` et `dict-pt-BR`.
  'settings.tab.image': 'même mot en français',
  'unit.day.short': '« d » pour day/día/dia',
  'unit.hour.short': '« h » dans les quatre langues',
  'unit.minute.short': '« min » dans les quatre langues',
  'unit.second.short': '« s » dans les quatre langues',
  'unit.million': '« M » en français comme en anglais',
  // Gabarit de ponctuation : seul le français met une espace avant le deux-points, donc les
  // trois autres langues partagent la même forme. C'est le but de cette clé.
  'bi.creditLine': 'ponctuation : identique hors du français',
  // Laboratoire scientifique (GAL-SCIENCE-LAB-001) : gabarits d'un nombre et d'une unité, et deux mots communs.
  'lab.g.timer': 'un nombre et « s », l’unité du SI',
  'lab.s.zoom': '« zoom » s’écrit pareil dans les quatre langues',
  'lab.s.volumeRatio':
    '« Volume » s’écrit pareil en anglais, en français et en portugais',
  'lab.s.timeS': 'un nombre et « s », l’unité du SI',
  'lab.s.timeMin': 'un nombre et « min », l’abréviation du SI',
  'lab.s.timeMS': 'minutes et secondes : abréviations du SI',
  'lab.s.timeHM': 'heures et minutes : abréviations du SI',
  'lab.o.pause': '« Pause » s’écrit pareil en anglais et en français',
  'lab.o.angleValue':
    'un angle en degrés : « ° » collé en espagnol et en portugais comme en anglais',
  'lab.s.axis.linear': '« Linear » s’écrit pareil en anglais et en portugais',
  'lab.o.ratio21':
    'Europa / Io : les deux noms s’écrivent pareil en anglais et en portugais',
  // Lumière et éclipses, énergie stellaire (GAL-SCIENCE-LAB-002).
  'lab.l.h.phase': '« Phase » s’écrit pareil en anglais et en français',
  'lab.l.f.phaseName': '« Phase » s’écrit pareil en anglais et en français',
  'lab.l.f.solarKind': '« Type » s’écrit pareil en anglais et en français',
  'lab.l.f.lunarKind': '« Type » s’écrit pareil en anglais et en français',
  'lab.l.f.magnitude':
    '« Magnitude » s’écrit pareil en anglais, en français et en portugais',
  'lab.l.umbra':
    '« Umbra » s’écrit pareil en anglais et en espagnol et portugais',
  'lab.l.penumbra':
    '« Penumbra » s’écrit pareil en anglais, en espagnol et en portugais',
  'lab.l.kind.solar.total':
    '« total » s’écrit pareil en anglais, espagnol et portugais',
  'lab.l.kind.lunar.total':
    '« total » s’écrit pareil en anglais, espagnol et portugais',
  'lab.l.pct':
    'un nombre et « % » collé : même écriture en anglais et en portugais',
  'lab.e.kelvin': 'un nombre et « K », l’unité du SI',
  'lab.e.kelvinPlus': 'des kelvins et des degrés : unités du SI',
  'lab.e.lsun': 'un nombre et « L☉ », le symbole de la luminosité solaire',
  'lab.e.rsun': 'un nombre et « R☉ », le symbole du rayon solaire',
  'lab.e.wm2': 'un nombre et « W/m² », l’unité du SI',
  // L'espace profond (GAL-UNIVERSE-EXPANSION-001) : des gabarits sans mot à traduire, ou un mot identique.
  'ds.listItem': 'deux emplacements et un point médian, sans mot à traduire',
  'ds.ring': 'un nombre et une unité du SI, sans mot à traduire',
  'ds.card.directionValue':
    'deux angles galactiques l et b, sans mot à traduire',
  'ds.card.referenceValue': 'auteurs, année et DOI, sans mot à traduire',
  'ds.selectedAnnounce': 'un nom et une distance, sans mot à traduire',
  'ds.card.distance': '« distance » s’écrit pareil en anglais et en français',
};

const OTHER_LOCALES = LOCALES.filter(
  (locale): locale is Exclude<Locale, 'en'> => locale !== 'en'
);
const KEYS = Object.keys(en);

describe('fidélité des traductions', () => {
  it('trouve bien les quatre dictionnaires et leurs clés', () => {
    // Borne : un relevé vide rendrait tout le reste vert sans rien prouver.
    expect(LOCALES).toHaveLength(4);
    expect(KEYS.length).toBeGreaterThan(300);
    for (const locale of LOCALES)
      expect(Object.keys(messages[locale]).sort()).toEqual([...KEYS].sort());
  });

  for (const locale of OTHER_LOCALES) {
    it(`garde chaque nombre de l’anglais en ${locale}`, () => {
      const drift: string[] = [];
      for (const key of KEYS) {
        const source = digits(en[key as keyof typeof en]);
        const target = digits(messages[locale][key as keyof typeof en]);
        if (source.join(',') !== target.join(','))
          drift.push(`${key} : en=[${source}] ${locale}=[${target}]`);
      }
      expect(
        drift,
        'un nombre déplacé ou perdu dans une traduction est une affirmation fausse'
      ).toEqual([]);
    });

    it(`garde chaque gabarit d’interpolation en ${locale}`, () => {
      const drift: string[] = [];
      for (const key of KEYS) {
        const source = placeholders(en[key as keyof typeof en]);
        const target = placeholders(messages[locale][key as keyof typeof en]);
        if (source.join(',') !== target.join(','))
          drift.push(`${key} : en=[${source}] ${locale}=[${target}]`);
      }
      expect(
        drift,
        'un gabarit perdu fait disparaître la valeur qu’il portait, sans erreur'
      ).toEqual([]);
    });

    it(`ne traduit aucun nom propre ni sigle en ${locale}`, () => {
      const lost: string[] = [];
      for (const key of KEYS) {
        const source = en[key as keyof typeof en];
        const target = messages[locale][key as keyof typeof en];
        for (const name of UNTRANSLATABLE)
          if (source.includes(name) && !target.includes(name))
            lost.push(`${key} : « ${name} » absent de la version ${locale}`);
      }
      expect(lost).toEqual([]);
    });

    it(`ne laisse aucune valeur vide ni mal découpée en ${locale}`, () => {
      const bad: string[] = [];
      for (const key of KEYS) {
        const value = messages[locale][key as keyof typeof en];
        if (value.trim() === '') bad.push(`${key} : vide`);
        else if (value !== value.trim()) bad.push(`${key} : espace aux bords`);
      }
      expect(bad).toEqual([]);
    });
  }

  it('ne laisse aucune valeur identique à l’anglais sans raison écrite', () => {
    const undeclared: string[] = [];
    for (const locale of OTHER_LOCALES)
      for (const key of KEYS)
        if (
          messages[locale][key as keyof typeof en] ===
            en[key as keyof typeof en] &&
          IDENTICAL_TO_ENGLISH[key] === undefined
        )
          undeclared.push(`${locale} / ${key}`);
    expect(
      undeclared,
      'une valeur restée en anglais est soit un oubli, soit une décision : dans le second cas ' +
        'elle s’écrit dans IDENTICAL_TO_ENGLISH avec sa raison'
    ).toEqual([]);
  });

  it('ne garde aucune exception qui ne serve plus', () => {
    const useless = Object.keys(IDENTICAL_TO_ENGLISH).filter(
      (key) =>
        !OTHER_LOCALES.some(
          (locale) =>
            messages[locale][key as keyof typeof en] ===
            en[key as keyof typeof en]
        )
    );
    expect(
      useless,
      'ces clés ne sont plus identiques à l’anglais : retirer leur exception'
    ).toEqual([]);
  });

  it('attrape vraiment une traduction infidèle', () => {
    // Falsification INTÉGRÉE : sans elle, ces quatre tests passeraient aussi sur des
    // comparateurs cassés. Chaque mutation est celle qu'une traduction automatique produit.
    expect(digits('24 mil millones de km')).toEqual(['24']);
    expect(digits('25 mil millones de km')).not.toEqual(digits('24 mil'));
    expect(digits('1,50')).toEqual(['1', '50']);
    expect(placeholders('{count} cuerpos coinciden.')).toEqual(['{count}']);
    expect(placeholders('cuerpos coinciden.')).toEqual([]);
    expect('Datos de la NASA'.includes('NASA')).toBe(true);
    expect('Datos de la ANSA'.includes('NASA')).toBe(false);
  });
});

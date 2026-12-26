/**
 * Fiche d'information d'un corps (#body-info).
 *
 * S'ouvre à chaque sélection (barre de navigation, clic 3D, label Explo — toutes routées
 * par `PlanetNavigation.selectBody`, cf. `MainSolarSystemApp`) et affiche les données
 * documentaires du catalogue (`realData`). Purement lecture : aucun impact sur la simulation.
 * Le contenu est dérivé du catalogue — ajouter un corps n'exige aucune édition ici.
 */
import { localizedOrKey } from '@/i18n/localizedOrKey';
import { loadCardText } from '@/config/cardText';
import { factProvenancePending } from '@/config/cardFacts';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import {
  allBodies,
  illustrativeBasisOf,
  isPlainSurface,
} from '@/config/catalog';
import {
  colorNatureOf,
  HALF_SHAPE_BY_BODY,
  MEASURED_TINT_BODIES,
  SURFACE_OBSERVED_BY_BODY,
  SURFACE_SEEN_BY_BODY,
} from '@/config/colorNature';
import { TEXTURE_SETTINGS } from '@/config/engine';
import { formatIsoDay } from '@/core/dateText';
import { kelvinWithConversion, superscript } from '@/core/numberText';
import { KM_PER_AU, SQRT_K } from '@/core/ScaleService';
import { RAD_TO_DEG as RAD2DEG } from '@/core/MathConstants';
import {
  t,
  intlLocale,
  getLocale,
  onLocaleChange,
  LOCALES,
  type Locale,
  withLabel,
} from '@/i18n';
import { bodyDisplayName, bodyDescription } from '@/i18n/bodyText';
import { NAVIGABLE_BODIES } from '@/config/navigable';
import type { CelestialBodyConfig, FactField, FactProvenance } from '@/types';
import {
  AXIAL_TILT_DISPLAY_DECIMALS,
  bodyFact,
  citationOrder,
  displayedAbsoluteUncertainty,
  displayedUncertainty,
  oneBarTemperatureGap,
  SCIENTIFIC_MASS_KG,
  surfacePressureDisplay,
  type FactEntry,
  type FactValue,
} from '@/core/bodyFacts';
import { FACT_SOURCE_HOSTS, factSource } from '@/config/factSources';
import { bodyAccentColor, hexToRgbTriplet, onAccentChange } from './bodyAccent';
import {
  convertAcceleration,
  convertDensity,
  convertDistanceKm,
  convertMassKg,
  convertPressureBar,
  convertSpeedMs,
  getUnitSystem,
  distanceDecimals,
  convertTemperatureC,
  onUnitSystemChange,
} from '@/core/units';
import { safeExternalUrl } from '@/utils/safeUrl';
import {
  diametersOff,
  type MeasuredWindow,
  type PositionSource,
} from '@/core/positionProvenance';
import {
  gravityLabelKey,
  radiusLabelKey,
  rotationLabelKey,
  temperatureLabelKey,
} from '@/core/factQuantity';
import {
  DAY_MS,
  temporalCategoryLabelKey,
  type TemporalStamp,
} from '@/core/temporal';
import type { OverlayCoordinator } from './overlayCoordinator';
import { NEAR_GROUND_EVENT } from './nearGroundEvent';

const C_KM_PER_S = 299_792.458; // vitesse de la lumière

// Corps du catalogue ET objets d'instrument : une sonde sélectionnée ouvre la même fiche que
// n'importe quel corps (cf. `config/navigable.ts`). Elle n'affiche que ce qui existe pour
// elle — nom, catégorie, description — parce qu'aucun FAIT chiffré la concernant n'est encore
// sourcé, et qu'un fait sans provenance ne s'affiche pas.
const CONFIGS = NAVIGABLE_BODIES;
/** Parent réel de chaque satellite, lu dans l'imbrication du catalogue — jamais déduit du `kind`. */
const PARENT_OF = new Map(
  allBodies(CELESTIAL_CONFIG).map((e) => [e.name, e.parentName])
);

/** Rang de chaque planète (1 = Mercure) dérivé de l'ordre du catalogue, pour le sous-titre. */
const PLANET_ORDINALS = ((): Map<string, number> => {
  const map = new Map<string, number>();
  let n = 0;
  for (const [name, cfg] of Object.entries(CELESTIAL_CONFIG.bodies)) {
    if (cfg.kind === 'planet') map.set(name, ++n);
  }
  return map;
})();

// ── Formateurs (locale courante : séparateurs de milliers/décimales adaptés à la langue) ──

// `toLocaleString(locale, options)` reconstruit un formateur `Intl` à CHAQUE appel ; le readout
// de distance en appelle plusieurs par image (~500 ms propres sur 10 s au profil, Explo, le
// 2026-10-29). Un formateur par (langue, décimales) est gardé.
const numberFormats = new Map<string, Intl.NumberFormat>();

function num(n: number, maxFractionDigits = 0): string {
  const locale = intlLocale();
  const key = `${locale}|${maxFractionDigits}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, {
      maximumFractionDigits: maxFractionDigits,
    });
    numberFormats.set(key, format);
  }
  return format.format(n);
}

/**
 * Seuil au-dessus duquel la masse s'écrit en puissance de dix. La notation scientifique est
 * indispensable pour un corps (1,9 × 10²⁷ kg) et absurde pour une sonde : Voyager 1 a d'abord
 * affiché « 7,22 × 10² kg » là où sa source publie 721,9 kg. Vu à l'écran, pas déduit.
 */

function formatMass(kg: number): string {
  // Sous le seuil, l'arrondi entier effaçait la précision PUBLIÉE : la NASA donne 721,9 kg
  // pour Voyager 1, et la fiche affichait « 722 kg ». Une décimale suffit, et elle ne
  // s'affiche que si la source en porte une (6500 kg reste « 6500 kg »).
  const mass = convertMassKg(kg);
  if (mass.value < SCIENTIFIC_MASS_KG)
    return `${num(mass.value, 1)} ${mass.unit}`;
  const exp = Math.floor(Math.log10(mass.value));
  const mantissa = mass.value / 10 ** exp;
  return `${num(mantissa, 2)} × 10${superscript(exp)} ${mass.unit}`;
}

/**
 * Période de rotation, en heures (puis en jours si très longue), telle que la lit
 * `core/bodyFacts.factValue` dans la vitesse de rotation axiale. Sidérale, synodique ou non
 * qualifiée selon ce que la source déclare (le LIBELLÉ le dit, `core/factQuantity.ts`) ; ce
 * n'est en tout cas pas le jour solaire :
 * Mercure tourne en 58,6 j mais son jour solaire dure 176 j. La valeur est déjà absolue : le
 * signe porte le sens (Triton rétrograde), pas la durée ; sans cela Triton affichait « -142h 57m ».
 */
function formatSiderealRotation(hours: number): string {
  if (hours < 48) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    const hour = t('unit.hour.short');
    return m ? `${h}${hour} ${m}${t('unit.minute.short')}` : `${h}${hour}`;
  }
  // Une décimale : Mercure tourne en 58,7 j et Donaldjohanson en 10,5, pas en 59 et 10.
  return `${num(hours / 24, 1)} ${t('unit.day.short')}`;
}

function formatPeriod(days: number): string {
  // Deux décimales sous dix jours : Protée (1,12 j) s'affichait « 1 j ».
  if (days < 10) return `${num(days, 2)} ${t('unit.day.short')}`;
  return days < 400
    ? `${num(days)} ${t('unit.day.short')}`
    : `${num(days / 365.25, 1)} ${t('unit.year.short')}`;
}

// ── Bloc live (Explo) : distance réelle depuis la caméra + temps-lumière ──
// Fusionné depuis l'ancien HUD « TARGET ». La distance vient de la caméra en unités
// scène (explo : AU × SQRT_K) ; on la reconvertit en km puis en AU / temps-lumière.

/** Exportée pour `ui/capture.ts` (cartouche d'export image) — même conversion, pas de doublon. */
export function sceneUnitsToKm(sceneUnits: number): number {
  return (sceneUnits / SQRT_K) * KM_PER_AU;
}

export function formatLiveDistance(km: number): string {
  const au = km / KM_PER_AU;
  const auStr = `${num(au, 3)} ${t('unit.au')}`;
  const { value: dist, unit } = convertDistanceKm(km);
  let kmStr: string;
  if (dist >= 1e9) kmStr = `${num(dist / 1e9, 2)} ${t('unit.billion')} ${unit}`;
  else if (dist >= 1e6)
    kmStr = `${num(dist / 1e6, 1)} ${t('unit.million')} ${unit}`;
  else kmStr = `${num(Math.round(dist))} ${unit}`;
  return `${auStr} · ${kmStr}`;
}

function formatLightTime(km: number): string {
  const s = km / C_KM_PER_S;
  const light = t('unit.light');
  const hour = t('unit.hour.short');
  const minute = t('unit.minute.short');
  const second = t('unit.second.short');
  if (s < 1) return `${num(Math.round(s * 1000))} ms ${light}`;
  if (s < 60) return `${num(s, 1)} ${second} ${light}`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    return `${m} ${minute} ${Math.round(s - m * 60)} ${second} ${light}`;
  }
  const h = Math.floor(s / 3600);
  return `${h} ${hour} ${Math.round((s - h * 3600) / 60)} ${minute} ${light}`;
}

// ── Provenance temporelle de la position (source, catégorie, écart mesuré) ──

/** Ce que la fiche affiche de la position du corps à la date de la scène. */
export interface PositionProvenanceView {
  source: PositionSource;
  stamp: TemporalStamp;
  /** Écart moyen mesuré à Horizons sur la fenêtre la plus étroite qui contient la date. */
  error: MeasuredWindow | null;
  /** L'écart est alors mesuré aux positions que donne cet article, entre ces deux jours, pas à Horizons. */
  article?: { article: string; from: string; to: string };
}

/**
 * Fenêtre mesurée affichée en ANNÉES. Le jour exact donnerait une précision que la fenêtre n'a
 * pas (elles tombent à quelques jours d'un 1er janvier : 1900-01-02, 2035-12-31), et aucune des
 * deux bornes ne doit annoncer plus que ce qui a été mesuré :
 *   - début : année la PLUS PROCHE (2015-12-31 → 2016, et non 2015) ;
 *   - fin : année du DERNIER JOUR mesuré (fin stockée exclusive), donc jamais arrondie vers le
 *     haut (2100-12-29 → 2100, et non 2101).
 */
function windowYears(from: number, toExclusive: number): [string, string] {
  const startYear = new Date(from).getUTCFullYear();
  const nextYear = yearStartMs(startYear + 1);
  const start =
    from - yearStartMs(startYear) <= nextYear - from
      ? startYear
      : startYear + 1;
  return [
    yearText(start),
    yearText(new Date(toExclusive - DAY_MS).getUTCFullYear()),
  ];
}

/**
 * Le 1er janvier d'une année, y compris de 0 à 99 et avant l'an 1. `Date.UTC` place les années
 * 0 à 99 en 1900-1999 : la première tranche de l'ère, l'an 1, était comparée à 1901.
 */
function yearStartMs(year: number): number {
  const d = new Date(0);
  d.setUTCFullYear(year, 0, 1);
  return d.getTime();
}

/**
 * Une année ASTRONOMIQUE telle qu'un lecteur l'écrit (front des années avant J.-C., ligne 22.10) :
 * l'année 0 est 1 av. J.-C., l'année -1000 est 1001 av. J.-C. Sans cela la fiche aurait écrit
 * « de -1000 à 0 » pour une tranche que le permalien sait déjà ouvrir.
 */
function yearText(year: number): string {
  return year >= 1
    ? String(year)
    : t('position.yearBeforeEra', { year: 1 - year });
}

/**
 * Deux lignes : « source · catégorie (· confiance) » puis l'écart mesuré, ou le fait qu'il ne
 * l'a pas été à cette date. La catégorie et l'écart sont deux axes : « prédit » ne dit rien de
 * l'exactitude, le chiffre si.
 */
export function formatPositionProvenance(view: PositionProvenanceView): {
  source: string;
  error: string;
  /** Seconde phrase quand l'écart dépasse le diamètre du corps (`core/positionProvenance.ts`). */
  offset: string | null;
} {
  const parts = [
    t(`position.source.${view.source}`),
    t(temporalCategoryLabelKey(view.stamp.category)),
  ];
  if (view.stamp.confidence === 'reduced')
    parts.push(t('time.confidence.reduced'));
  if (!view.error)
    return {
      source: parts.join(' · '),
      error: view.article
        ? t('position.error.publishedOutside', {
            article: view.article.article,
            from: view.article.from.slice(0, 4),
            to: view.article.to.slice(0, 4),
          })
        : t('position.error.none'),
      offset: null,
    };
  const { value, unit } = convertDistanceKm(view.error.meanKm);
  const [from, to] = windowYears(view.error.from, view.error.to);
  const diameters = diametersOff(view.error);
  return {
    source: parts.join(' · '),
    error: t(view.article ? 'position.error.published' : 'position.error', {
      article: view.article?.article ?? '',
      distance: `${value.toLocaleString(intlLocale(), { maximumSignificantDigits: 2 })} ${unit}`,
      from,
      to,
    }),
    offset:
      diameters === null
        ? null
        : t('position.offset', {
            times: diameters.toLocaleString(intlLocale(), {
              maximumSignificantDigits: 2,
            }),
          }),
  };
}

// ── Construction des lignes de la fiche depuis la config d'un corps ──

export interface Stat {
  label: string;
  value: string;
  /** Raison, quand la valeur n'est pas affichée (non publiée, ou pas encore sourcée). */
  note?: string;
  /** Numéro de la source dans la liste « Sources » de la fiche. */
  sourceIndex?: number;
  /** Date de validité mise en forme, pour un fait qui évolue (« août 2026 »). */
  asOf?: string;
  /**
   * Remarque LISIBLE à côté de la valeur (lot 51) : deux documents d'une même source qui
   * divergent se montrent côte à côte, la fiche ne tranche pas en silence.
   */
  remark?: string;
  /** Méthode, précision et source, lisibles en infobulle et par un lecteur d'écran. */
  provenance?: string;
}

/**
 * Marque une valeur non affichée, distincte d'un zéro ou d'une absence. Traduite (« n/a »,
 * « n.d. ») plutôt qu'un tiret cadratin, qu'aucun texte affiché n'emploie.
 */
const unknownMark = (): string => t('stat.unknown.value');

/**
 * Les hôtes Wikipédia autorisés pour le lien « En savoir plus », un par langue livrée.
 *
 * DÉRIVÉE de `LOCALES` plutôt qu'écrite à la main : une cinquième langue autoriserait son hôte
 * du même coup. Le portugais du Brésil lit `pt.wikipedia.org`, qui est l'hôte de toute la
 * lusophonie — Wikipédia n'a pas de domaine `pt-br`.
 */
const WIKIPEDIA_HOSTS = new Set(
  LOCALES.map((locale) => `${locale.split('-')[0]}.wikipedia.org`)
);

/**
 * La langue à lire dans un texte du catalogue.
 *
 * C'était `getLocale() === 'fr' ? 'fr' : 'en'`, donc l'espagnol et le portugais recevaient de
 * l'anglais. Depuis le lot 20 les quatre langues sont obligatoires dans une fiche
 * (`src/registry/schema/*.ts`), donc il n'y a plus rien à replier ici.
 */

/** `2026-08` ou `2026-08-17` → « August 2026 » / « août 2026 » dans la langue courante. */
function formatAsOf(asOf: string): string {
  const [year, month] = asOf.split('-').map(Number);
  if (!month) return String(year);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(
    intlLocale(),
    { month: 'long', year: 'numeric', timeZone: 'UTC' }
  );
}

/** Un jour en toutes lettres, ordinal du 1er du mois compris (`core/dateText.ts`). */
const formatDay = (iso: string): string =>
  formatIsoDay(iso, getLocale(), intlLocale());

/** Une vitesse publiée en m/s, dans l'unité choisie (« 150 m/s » ou « 336 mph »). */
function formatSpeed(ms: number): string {
  const speed = convertSpeedMs(ms);
  return `${num(speed.value)}\u00a0${speed.unit}`;
}

/**
 * Le nombre de décimales qui garde TROIS chiffres significatifs à une valeur positive : une
 * pression de 0,0875 psi (Mars) ne se lit pas « 0,088 » arrondi à l'unité, et 1 334 psi (Vénus)
 * n'a pas besoin de décimales.
 */
function significantDecimals(value: number): number {
  if (!(value > 0)) return 0;
  return Math.min(8, Math.max(0, 2 - Math.floor(Math.log10(value))));
}

/**
 * Une masse volumique en kg/m³ dans l'unité choisie. Le métrique garde ses décimales d'origine ;
 * l'impérial en veut assez pour garder trois chiffres significatifs, parce que 0,16 kg/m³ vaut
 * 0,00999 lb/ft³ et que deux décimales l'écriraient « 0,01 ».
 */
function formatDensity(
  kgM3: number,
  baseDecimals: number,
  separator: string
): string {
  const density = convertDensity(kgM3);
  const decimals =
    getUnitSystem() === 'imperial'
      ? Math.max(baseDecimals, significantDecimals(density.value))
      : baseDecimals;
  return `${num(density.value, decimals)}${separator}${density.unit}`;
}

/** Valeur mise en forme d'un fait, dans l'unité choisie par l'utilisateur. */
function formatFact(name: string, field: FactField, value: FactValue): string {
  if (value.kind === 'date') return formatDay(value.iso);
  // Un nom se montre tel que la source l'écrit, dans les deux langues : le traduire, ce serait
  // publier une chaîne que la garde de `factProvenance.test.ts` ne peut plus confronter.
  if (value.kind === 'name') return value.text;
  if (value.kind === 'range')
    return formatRangeFact(field, value.min, value.max);
  if (value.kind === 'latitudeBands')
    // Les vents de Jupiter et de Saturne, écrits comme la source les publie (lot 51).
    return t('stat.windBands', {
      below: formatSpeed(value.belowMaxMs),
      lat: num(value.belowLatDeg),
      above: formatSpeed(value.aboveMaxMs),
    });
  return formatNumericFact(name, field, value.value);
}

/** Un kelvin publié, suivi de sa conversion dans l'unité choisie (« 165 K (-108 °C) »). */
const formatKelvin = (kelvin: number): string =>
  kelvinWithConversion(kelvin, num);

/**
 * Un INTERVALLE publié comme tel (lot 51) : « 19,1 à 20,3 km ». Seuls les deux champs dont une
 * source écrit un intervalle l'acceptent ; tout autre champ échoue bruyamment plutôt que de
 * publier une forme que personne n'a relue.
 */
function formatRangeFact(field: FactField, min: number, max: number): string {
  switch (field) {
    case 'scaleHeightKm': {
      const a = convertDistanceKm(min);
      const b = convertDistanceKm(max);
      return `${t('stat.range', { min: num(a.value, 1), max: num(b.value, 1) })} ${a.unit}`;
    }
    case 'meanMolecularWeight':
      return `${t('stat.range', { min: num(min, 2), max: num(max, 2) })} g/mol`;
    case 'windSpeedMs':
      return `${t('stat.range', { min: num(convertSpeedMs(min).value), max: num(convertSpeedMs(max).value) })}\u00a0${convertSpeedMs(min).unit}`;
    default:
      throw new Error(`intervalle inattendu pour ${field}`);
  }
}

function formatNumericFact(
  name: string,
  field: FactField,
  value: number
): string {
  switch (field) {
    case 'radiusKm': {
      const radius = convertDistanceKm(value);
      // Décimales selon l'ordre de grandeur. Sans ça un corps sous le kilomètre s'affichait
      // « 0 km » : Bennu, 242 mètres de rayon, annonçait donc zéro. L'arrondi par défaut
      // convient aux planètes parce qu'elles se comptent en milliers de kilomètres, pas parce
      // qu'il serait correct en général.
      return `${num(radius.value, distanceDecimals(radius.value))} ${radius.unit}`;
    }
    case 'distanceAU': {
      // Demi-grand axe mesuré depuis le PARENT pour un satellite (Titan → Saturne).
      if (PARENT_OF.get(name)) {
        const fromParent = convertDistanceKm(value * KM_PER_AU);
        // Décimales selon l'ordre de grandeur, comme le rayon : 1,152 km lisait « 1 km ».
        return `${num(fromParent.value, distanceDecimals(fromParent.value))} ${fromParent.unit}`;
      }
      return `${num(value, 2)} ${t('unit.au')}`;
    }
    case 'massKg':
      return formatMass(value);
    case 'gravity':
      // Deux décimales effaçaient la gravité des petites lunes : Phobos (0,0057) lisait « 0,01 ».
      return `${num(convertAcceleration(value).value, value < 0.1 ? 4 : 2)} ${convertAcceleration(value).unit}`;
    case 'meanTempC': {
      const temp = convertTemperatureC(value);
      return `${num(temp.value)} ${temp.unit}`;
    }
    case 'rotationPeriod':
      return formatSiderealRotation(value);
    case 'orbitPeriodDays':
      return formatPeriod(value);
    case 'moonCount':
      return num(value);
    case 'axialTilt':
      return `${num(value * RAD2DEG, AXIAL_TILT_DISPLAY_DECIMALS)}°`;
    case 'eccentricity':
      // Sans unité, et ce sont les décimales qui portent l'information : 1,2011 pour
      // ʻOumuamua dit « à peine hyperbolique », 6,141 pour 3I/ATLAS dit tout autre chose.
      return num(value, 4);
    case 'perihelionAU':
      return `${num(value, 3)} ${t('unit.au')}`;
    case 'absoluteMagnitude':
      // Deux décimales, celles que la SBDB publie ; l'incertitude suit en valeur absolue.
      return num(value, 2);
    case 'temperature1BarK':
    case 'temperature01BarK':
      return formatKelvin(value);
    case 'density1BarKgM3':
      return formatDensity(value, 2, ' ');
    case 'surfacePressureBar': {
      if (getUnitSystem() === 'imperial') {
        const psi = convertPressureBar(value);
        return `${num(psi.value, significantDecimals(psi.value))}\u00a0${psi.unit}`;
      }
      const pressure = surfacePressureDisplay(value);
      return `${num(pressure.value, 3)}\u00a0${pressure.unit}`;
    }
    case 'surfaceDensityKgM3':
      return formatDensity(value, 3, '\u00a0');
    case 'scaleHeightKm': {
      const height = convertDistanceKm(value);
      return `${num(height.value, 1)} ${height.unit}`;
    }
    case 'meanMolecularWeight':
      return `${num(value, 2)} g/mol`;
    case 'windSpeedMs':
      return formatSpeed(value);
    case 'launchDate':
    case 'firstObservation':
    case 'launchVehicle':
    case 'launchSite':
      // Dates et noms passent par `formatFact`, qui n'arrive jamais ici avec un nombre.
      throw new Error(`fait non numérique formaté comme un nombre : ${field}`);
  }
}

function factLabel(
  name: string,
  field: FactField,
  provenance?: FactProvenance
): string {
  const parent = PARENT_OF.get(name) ?? null;
  switch (field) {
    case 'radiusKm':
      return t(radiusLabelKey(provenance));
    case 'distanceAU':
      // L'ancien libellé disait « Distance (Terre) » pour toutes les lunes, faux sauf pour la Lune.
      return parent
        ? t('stat.meanDistanceFrom', { parent: bodyDisplayName(parent) })
        : t('stat.meanDistanceSun');
    case 'massKg':
      return t('stat.mass');
    case 'gravity':
      return t(gravityLabelKey(provenance));
    case 'meanTempC':
      return t(temperatureLabelKey(provenance));
    case 'rotationPeriod':
      return t(rotationLabelKey(provenance));
    case 'orbitPeriodDays':
      return parent ? t('stat.orbit') : t('stat.year');
    case 'moonCount':
      return t('stat.knownMoons');
    case 'axialTilt':
      return t('stat.axialTilt');
    case 'launchDate':
      return t('stat.launchDate');
    case 'firstObservation':
      return t('stat.firstObservation');
    case 'eccentricity':
      return t('stat.eccentricity');
    case 'perihelionAU':
      return t('stat.perihelion');
    case 'launchVehicle':
      return t('stat.launchVehicle');
    case 'launchSite':
      return t('stat.launchSite');
    case 'absoluteMagnitude':
      return t('stat.absoluteMagnitude');
    case 'temperature1BarK':
      return t('stat.temperature1Bar');
    case 'temperature01BarK':
      return t('stat.temperature01Bar');
    case 'density1BarKgM3':
      return t('stat.density1Bar');
    case 'surfacePressureBar':
      return t('stat.surfacePressure');
    case 'surfaceDensityKgM3':
      return t('stat.surfaceDensity');
    case 'scaleHeightKm':
      return t('stat.scaleHeight');
    case 'meanMolecularWeight':
      return t('stat.meanMolecularWeight');
    case 'windSpeedMs':
      return t('stat.winds');
  }
}

/**
 * Ordre des lignes de la fiche. Les sept derniers faits ne concernent que la couche
 * instrument : `core/bodyFacts.notApplicableFacts` les déclare hors sujet pour tout corps du
 * catalogue, et réciproquement, de sorte qu'un seul ordre serve les deux familles.
 */
const CARD_FACT_ORDER: readonly FactField[] = [
  'radiusKm',
  'distanceAU',
  'massKg',
  'gravity',
  'meanTempC',
  'temperature1BarK',
  'temperature01BarK',
  'density1BarKgM3',
  'surfacePressureBar',
  'surfaceDensityKgM3',
  'scaleHeightKm',
  'meanMolecularWeight',
  'windSpeedMs',
  'rotationPeriod',
  'orbitPeriodDays',
  'moonCount',
  'axialTilt',
  'launchDate',
  'launchVehicle',
  'launchSite',
  'eccentricity',
  'perihelionAU',
  'firstObservation',
  'absoluteMagnitude',
];

const cardEntries = (cfg: CelestialBodyConfig): FactEntry[] =>
  CARD_FACT_ORDER.map((field) => bodyFact(cfg, field));

/**
 * Lignes de la fiche. La décision de ce qui s'affiche comme un fait appartient à
 * `core/bodyFacts.ts`, partagée avec la page publique du corps ; ce module ne fait que
 * mettre en forme. Exportée pour les tests : les libellés sont une affirmation scientifique.
 */
export function bodyStats(name: string, cfg: CelestialBodyConfig): Stat[] {
  if (!cfg.realData) return [];
  const entries = cardEntries(cfg);
  const citations = citationOrder(entries);
  const stats: Stat[] = [];
  for (const entry of entries) {
    if (entry.status === 'absent') continue;
    const label = factLabel(
      name,
      entry.field,
      entry.status === 'value' ? entry.provenance : undefined
    );
    if (entry.status === 'unknown') {
      // La ligne reste, avec sa raison : une ligne absente est ambiguë, l'utilisateur ne peut
      // pas distinguer « la science ne donne pas ce chiffre » de « le catalogue l'a oublié ».
      const prefix = entry.reason.unsourced
        ? t('stat.unsourced')
        : t('stat.unknown');
      stats.push({
        label,
        value: unknownMark(),
        note: withLabel(prefix, localizedOrKey(entry.reason)),
      });
      continue;
    }
    const { provenance } = entry;
    const formatted = formatFact(name, entry.field, entry.value);
    const uncertainty = displayedUncertainty(entry);
    const absolute = displayedAbsoluteUncertainty(entry);
    const source = factSource(provenance.source);
    stats.push({
      label,
      value:
        absolute !== null
          ? `${formatted} (±\u00a0${entry.field === 'axialTilt' ? `${num(absolute * RAD2DEG, AXIAL_TILT_DISPLAY_DECIMALS)}°` : num(absolute, 2)})`
          : uncertainty === null
            ? formatted
            : // Insécables : « (± 94 %) » ne doit jamais se couper entre ses signes.
              `${formatted} (±\u00a0${num(uncertainty * 100)}\u00a0%)`,
      sourceIndex: citations.get(provenance.source),
      ...(provenance.asOf ? { asOf: formatAsOf(provenance.asOf) } : {}),
      ...remarkFor(cfg, entry),
      provenance: [
        t(`fact.method.${provenance.method}`),
        provenance.detail ? localizedOrKey(provenance.detail) : undefined,
        provenance.citation,
        source ? `${source.publisher}, ${source.title}` : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
    });
  }
  return stats;
}

/** L'écart des deux températures à 1 bar du NSSDCA, dit sur la ligne de la fiche. */
function remarkFor(
  cfg: CelestialBodyConfig,
  entry: FactEntry
): { remark?: string } {
  if (entry.field !== 'temperature1BarK') return {};
  const gap = oneBarTemperatureGap(cfg);
  if (!gap) return {};
  const temp = convertTemperatureC(gap.tableC);
  return {
    remark: t('stat.temperature1BarGap', {
      value: `${num(temp.value)} ${temp.unit}`,
      gap: num(gap.gapK, 2),
    }),
  };
}

export interface SourceItem {
  index: number;
  publisher: string;
  title: string;
  url: string;
  /** Revue ou prépublication, année, date de consultation. */
  reference: string;
  /** Champs appuyés par cette source, avec leur méthode (« Rayon : mesuré »). */
  supports: string;
}

/** Sources citées par la fiche d'un corps, dans l'ordre de leurs numéros. */
export function bodySources(
  name: string,
  cfg: CelestialBodyConfig
): SourceItem[] {
  if (!cfg.realData) return [];
  const entries = cardEntries(cfg);
  const items: SourceItem[] = [];
  for (const [id, index] of citationOrder(entries)) {
    const source = factSource(id);
    if (!source) continue;
    // Regroupé par méthode : « Valeurs mesurées : rayon, masse · Valeurs dérivées : gravité ».
    const byMethod = new Map<string, string[]>();
    for (const e of entries)
      if (e.status === 'value' && e.provenance.source === id) {
        const labels = byMethod.get(e.provenance.method) ?? [];
        labels.push(factLabel(name, e.field, e.provenance));
        byMethod.set(e.provenance.method, labels);
      }
    const supports = [...byMethod]
      .map(([method, labels]) =>
        withLabel(t(`fact.methods.${method}`), labels.join(', '))
      )
      .join(' · ');
    items.push({
      index,
      publisher: source.publisher,
      title: source.title,
      url: source.url,
      reference: [
        source.kind === 'preprint' ? t('fact.kind.preprint') : source.journal,
        source.published?.slice(0, 4),
        t('fact.accessed', { date: formatDay(source.accessed) }),
      ]
        .filter(Boolean)
        .join(', '),
      supports,
    });
  }
  return items;
}

/**
 * Jeton ordinal localisé pour le rang planétaire — UNE RÈGLE PAR LANGUE, et les quatre forcées.
 *
 * Le genre du mot « planète » décide de la forme abrégée, et il change d'une langue à l'autre :
 * féminin en français (« 3ᵉ », « 1ʳᵉ »), masculin en espagnol et en portugais (« 3.º », « 3º »).
 * L'espagnol a en plus une forme apocopée devant un nom masculin singulier, « 1.er planeta ».
 * Un `Record<Locale, …>` plutôt qu'un `if (getLocale() === 'fr')` : la version précédente aurait
 * rendu « 3rd planeta desde el Sol » à un hispanophone, et rien ne l'aurait signalé.
 */
const ORDINAL: Record<Locale, (n: number) => string> = {
  en: (n) => {
    const t100 = n % 100;
    const suffix =
      t100 >= 11 && t100 <= 13
        ? 'th'
        : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
    return `${n}${suffix}`;
  },
  fr: (n) => (n === 1 ? '1ʳᵉ' : `${n}ᵉ`),
  es: (n) => (n === 1 ? '1.er' : `${n}.º`),
  'pt-BR': (n) => `${n}º`,
};

function ordinalToken(n: number): string {
  return ORDINAL[getLocale()](n);
}

/** Sous-titre selon la catégorie (« 3rd planet from the Sun », « Natural satellite »…). */
function subtitle(name: string, cfg: CelestialBodyConfig): string {
  switch (cfg.kind) {
    case 'star':
      return t('subtitle.star');
    case 'moon':
      return t('subtitle.moon');
    case 'dwarf':
      return t('subtitle.dwarf');
    case 'asteroid':
      return t('subtitle.asteroid');
    case 'comet':
      return t('subtitle.comet');
    case 'spacecraft':
      return t('subtitle.spacecraft');
    case 'interstellar':
      return t('subtitle.interstellar');
    case 'planet': {
      const n = PLANET_ORDINALS.get(name);
      if (!n) return t('subtitle.planet');
      return t('subtitle.planetOrdinal', { ordinal: ordinalToken(n) });
    }
    default:
      return '';
  }
}

export interface BodyInfoPanel {
  /** Affiche la fiche du corps `name` (rien si le corps est inconnu ou sans données). */
  show(name: string): void;
  /** Masque la fiche (ex. retour Vue Globale). */
  hide(): void;
  /**
   * Met à jour le bloc live (distance réelle + temps-lumière) à chaque frame en Explo.
   * `sceneDist` = distance caméra→cible en unités scène ; `null` (Éducatif ou vue libre)
   * masque le bloc. Sans effet si la fiche est masquée.
   */
  updateLive(sceneDist: number | null): void;
  /**
   * Provenance temporelle de la position du corps affiché, recalculée par
   * `ui/positionProvenance.ts` quand la date de la scène change. `null` masque le bloc.
   */
  updatePosition(view: PositionProvenanceView | null): void;
  /** Corps dont la fiche est ouverte (ou repliée mais sélectionné), sinon `null`. */
  currentBody(): string | null;
}

export function setupBodyInfo(coordinator?: OverlayCoordinator): BodyInfoPanel {
  const panel = document.getElementById('body-info');
  if (!panel)
    return {
      show: () => {},
      hide: () => {},
      updateLive: () => {},
      updatePosition: () => {},
      currentBody: () => null,
    };

  const dot = panel.querySelector<HTMLElement>('.bi-dot')!;
  const nameEl = panel.querySelector<HTMLElement>('.bi-name')!;
  const subEl = panel.querySelector<HTMLElement>('.bi-subtitle')!;
  const fictionalEl = panel.querySelector<HTMLElement>('.bi-fictional-badge')!;
  // Pastille « nature de la couleur » : créée ici, pas dans index.html (qui est recopié dans
  // chaque page générée), et posée juste après le badge « surface fictive ».
  const colorNatureEl = document.createElement('span');
  colorNatureEl.className = 'bi-color-nature';
  colorNatureEl.hidden = true;
  fictionalEl.after(colorNatureEl);
  const statsEl = panel.querySelector<HTMLElement>('.bi-stats')!;
  const descEl = panel.querySelector<HTMLElement>('.bi-desc')!;
  const surfaceNoteEl = panel.querySelector<HTMLElement>('.bi-surface-note');
  const creditEl = panel.querySelector<HTMLElement>('.bi-credit');
  const sourcesEl = panel.querySelector<HTMLDetailsElement>('.bi-sources');
  const sourcesList = sourcesEl?.querySelector<HTMLOListElement>('ol');
  const closeBtn = panel.querySelector<HTMLButtonElement>('.bi-close')!;
  // Déclencheur d'accès (dock haut-droit) : réaffiche la fiche du corps courant après
  // fermeture, sans reprendre le vol caméra. Masqué tant qu'aucun corps n'est sélectionné.
  const triggerBtn = document.querySelector<HTMLButtonElement>('#info-trigger');
  const moreEl = panel.querySelector<HTMLAnchorElement>('.bi-more')!;
  const liveEl = panel.querySelector<HTMLElement>('.bi-live')!;
  const liveDist = panel.querySelector<HTMLElement>('.bi-live-dist')!;
  const liveLt = panel.querySelector<HTMLElement>('.bi-live-lt')!;
  const positionEl = panel.querySelector<HTMLElement>('.bi-position');
  const positionSource = positionEl?.querySelector<HTMLElement>(
    '.bi-position-source'
  );
  const positionError =
    positionEl?.querySelector<HTMLElement>('.bi-position-error');
  const positionOffset = positionEl?.querySelector<HTMLElement>(
    '.bi-position-offset'
  );
  let lastPosition: PositionProvenanceView | null = null;

  /**
   * La personne a-t-elle déjà agi sur la page ?
   *
   * `navigator.userActivation` répondrait, mais pas partout ; deux écouteurs en capture le font
   * partout et disent la même chose. `once` : seule la PREMIÈRE fois compte.
   *
   * Ces écouteurs sont posés DANS l'initialisation et non au niveau du module. Au niveau du
   * module ils s'exécutent à l'import, et `pnpm verify` tourne en environnement `node` : deux
   * fichiers de test qui importent celui-ci cassaient alors sur « document is not defined ».
   */
  let userHasActed = false;
  for (const type of ['pointerdown', 'keydown'] as const) {
    document.addEventListener(type, () => (userHasActed = true), {
      capture: true,
      once: true,
    });
  }

  let visible = false;

  // REPLI SUR TÉLÉPHONE : à l'ouverture par une sélection la fiche ne montre que l'en-tête et la
  // distance, car ouverte en entier elle couvrait 43 % d'un écran de 390 x 844 et la moitié haute
  // du corps visé (mesuré en production le 2026-10-31). Ouverte par le bouton ⓘ, ou sur grand
  // écran, elle reste entière. Non persistant.
  const narrowQuery = window.matchMedia('(max-width: 640px)');
  const compactToggle = document.createElement('button');
  compactToggle.type = 'button';
  compactToggle.className = 'bi-toggle';
  const compactLabel = document.createElement('span');
  compactLabel.setAttribute('aria-hidden', 'true');
  compactToggle.append(compactLabel);
  closeBtn.before(compactToggle);
  let compact = false;
  const renderCompact = (): void => {
    panel.classList.toggle('is-compact', compact);
    compactToggle.setAttribute('aria-expanded', String(!compact));
    const label = t(compact ? 'bi.expand' : 'bi.collapse');
    compactToggle.setAttribute('aria-label', label);
    compactToggle.title = label;
    compactLabel.textContent = compact ? '▾' : '▴';
  };
  compactToggle.addEventListener('click', () => {
    compact = !compact;
    renderCompact();
  });
  renderCompact();

  const setVisible = (next: boolean): void => {
    visible = next;
    panel.hidden = !next;
    triggerBtn?.setAttribute('aria-expanded', String(next));
  };

  /**
   * RATTRAPE UN FOCUS QUI ALLAIT ÊTRE PERDU.
   *
   * Mesuré au lot 19 (défaut D4) : choisir un corps dans la palette ferme la palette, ouvre
   * cette fiche, change l'onglet et change l'adresse — et laisse `document.activeElement` sur
   * `document.body`. Après l'action PRINCIPALE de l'application, quelqu'un au clavier n'avait
   * plus aucun point d'ancrage et devait retabuler depuis le début du document.
   *
   * La fiche ne prend le focus QUE s'il allait être orphelin : sur le `body`, ou dans un
   * élément qu'on vient de masquer (le champ de la palette qui se referme). Si le focus est
   * ailleurs et bien vivant, on n'y touche pas : le voler serait un défaut de plus.
   *
   * On teste `closest('[hidden]')` et non la visibilité calculée : ces surfaces sont en
   * `position: fixed`, donc leur `offsetParent` est nul même quand elles sont affichées, et
   * un test de visibilité conclurait « perdu » à chaque fois.
   *
   * ET SEULEMENT SI LA PERSONNE A DÉJÀ AGI. Sans cette condition, arriver directement sur une
   * page de corps (`/mars/`, c'est-à-dire tout le trafic des pages indexables) posait le focus
   * sur le bouton « Fermer » avant le moindre geste. Mesuré : `:focus-visible` correspondait,
   * donc un anneau s'affichait chez quelqu'un venu d'un résultat de recherche, autour d'un
   * bouton qui ferme ce qu'il n'a pas ouvert. Un focus ne se rattrape que s'il a été perdu ;
   * au chargement, il n'a jamais existé.
   */
  const adoptOrphanedFocus = (): void => {
    if (!userHasActed) return;
    const active = document.activeElement;
    const orphaned =
      !active ||
      active === document.body ||
      !active.isConnected ||
      active.closest('[hidden]') !== null;
    if (orphaned) closeBtn.focus();
  };

  // Ferme la fiche mais garde le déclencheur (le corps reste sélectionné).
  const collapse = (): void => setVisible(false);
  coordinator?.register('body-info', collapse);

  closeBtn.addEventListener('click', collapse);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      collapse();
      triggerBtn?.focus();
    }
  });
  // AU SOL, SUR UN TÉLÉPHONE, la fiche se range : à Paris (390 x 844) l'interface couvrait 59 % de l'écran, dont 15 %
  // pour elle, et repliée elle n'y donne plus que la distance au centre de la planète. Une fois par approche : qui la
  // rouvre par ⓘ la garde. Le corps reste sélectionné.
  window.addEventListener(NEAR_GROUND_EVENT, () => {
    if (!visible || !narrowQuery.matches) return;
    const heldFocus = panel.contains(document.activeElement);
    collapse();
    if (heldFocus) triggerBtn?.focus();
  });
  triggerBtn?.addEventListener('click', () => {
    if (visible) collapse();
    else if (currentName) {
      coordinator?.requestOpen('body-info');
      compact = false;
      renderCompact();
      setVisible(true);
    }
  });

  // Masque totalement la fiche ET son déclencheur (retour Vue globale : plus de corps).
  const hide = (): void => {
    currentName = null;
    setVisible(false);
    if (triggerBtn) triggerBtn.hidden = true;
  };

  // Dernier corps affiché : permet de re-rendre la fiche telle quelle au changement de langue.
  let currentName: string | null = null;

  const render = (name: string): void => {
    const cfg = CONFIGS.get(name);
    // Pas de fiche pour la skybox ni les corps sans données documentaires.
    if (!cfg || cfg.kind === 'skybox' || !cfg.realData) {
      hide();
      return;
    }

    const accent = bodyAccentColor(cfg, name);
    panel.style.setProperty('--planet-rgb', hexToRgbTriplet(accent));
    dot.style.background = `rgb(${hexToRgbTriplet(accent)})`;
    nameEl.textContent = bodyDisplayName(name);
    subEl.textContent = subtitle(name, cfg);

    // Badge « surface fictive » : texture illustrative, pas une mosaïque scientifique fidèle.
    const illustrative = illustrativeBasisOf(name);
    fictionalEl.hidden = !illustrative;
    if (illustrative) {
      fictionalEl.textContent = t(
        illustrative === 'drawn' ? 'bi.fictional.drawn' : 'bi.fictional'
      );
      fictionalEl.title = t(`bi.fictional.hint.${illustrative}`);
    }

    // Nature de la couleur : redondante avec le badge quand la surface est déjà dite fictive.
    const nature = illustrative ? undefined : colorNatureOf(name);
    colorNatureEl.hidden = !nature;
    if (nature) {
      // Une atmosphère est un instantané : la date de l'observation fait partie de ce que montre la carte.
      const observed = SURFACE_OBSERVED_BY_BODY.get(name);
      const day = observed
        ? formatIsoDay(observed.day, getLocale(), intlLocale())
        : '';
      colorNatureEl.textContent = observed
        ? t('bi.color.dated', { nature: t(`bi.color.${nature}`), date: day })
        : t('bi.color', { nature: t(`bi.color.${nature}`) });
      colorNatureEl.title = observed
        ? `${t(`bi.color.${nature}.hint`)} ${t('bi.color.observedHint', { date: day })}`
        : t(`bi.color.${nature}.hint`);
      colorNatureEl.setAttribute(
        'aria-label',
        withLabel(colorNatureEl.textContent ?? '', colorNatureEl.title)
      );
    }

    statsEl.replaceChildren();
    // Sans sa provenance, chaque valeur se lirait « pas encore sourcée » : la liste attend la
    // première ouverture (`config/cardFacts.ts`), occupée plutôt que fausse.
    const factsPending = factProvenancePending();
    if (factsPending) statsEl.setAttribute('aria-busy', 'true');
    else statsEl.removeAttribute('aria-busy');
    for (const stat of factsPending ? [] : bodyStats(name, cfg)) {
      const dt = document.createElement('dt');
      dt.textContent = stat.label;
      const dd = document.createElement('dd');
      dd.textContent = stat.value;
      if (stat.note) {
        // `title` pour la souris, `aria-label` pour un lecteur d'ecran : une marque seule
        // n'annonce rien d'utile sans la raison qui l'accompagne.
        dd.title = stat.note;
        dd.setAttribute('aria-label', stat.note);
        dd.classList.add('is-unknown');
      }
      if (stat.asOf) {
        // Un fait qui évolue n'est vrai qu'à une date : elle se lit à côté du chiffre.
        const asOf = document.createElement('span');
        asOf.className = 'bi-asof';
        asOf.textContent = t('fact.asOf', { date: stat.asOf });
        dd.append(' ', asOf);
      }
      if (stat.sourceIndex !== undefined) {
        // Renvoi numéroté vers la liste des sources, comme une note de bas de page. La méthode
        // et la source complète sont dans l'infobulle et annoncées au lecteur d'écran.
        const ref = document.createElement('sup');
        ref.className = 'bi-ref';
        ref.textContent = String(stat.sourceIndex);
        dd.append(ref);
        if (stat.provenance) {
          dd.title = stat.provenance;
          const spoken = stat.asOf
            ? `${stat.value} ${t('fact.asOf', { date: stat.asOf })}`
            : stat.value;
          dd.setAttribute(
            'aria-label',
            `${spoken} (${withLabel(`${t('bi.source')} ${stat.sourceIndex}`, stat.provenance)})`
          );
        }
      }
      statsEl.append(dt, dd);
      if (stat.remark) {
        // Un second `<dd>` pour le même terme, sur toute la largeur de la grille : dans la
        // colonne des valeurs, la note s'empilait sur six lignes à 390 px.
        const remark = document.createElement('dd');
        remark.className = 'bi-remark';
        remark.textContent = `(${stat.remark})`;
        statsEl.append(remark);
      }
    }

    // Sources citées : repliées par défaut pour garder la fiche compacte, toujours présentes.
    if (sourcesEl && sourcesList) {
      const items = factsPending ? [] : bodySources(name, cfg);
      sourcesList.replaceChildren(
        ...items.map((item) => {
          const li = document.createElement('li');
          li.value = item.index;
          const link = document.createElement('a');
          const url = safeExternalUrl(item.url, FACT_SOURCE_HOSTS);
          if (url) {
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          }
          link.textContent = `${item.publisher}, ${item.title}`;
          const reference = document.createElement('span');
          reference.className = 'bi-source-ref';
          reference.textContent = item.reference;
          const supports = document.createElement('span');
          supports.className = 'bi-source-supports';
          supports.textContent = item.supports;
          li.append(link, reference, supports);
          return li;
        })
      );
      sourcesEl.hidden = items.length === 0;
    }

    const desc = bodyDescription(cfg);
    descEl.textContent = desc;
    descEl.hidden = !desc;
    // La date d'un instantané et ses latitudes complétées, ou la part vue d'une carte partielle, en clair.
    if (surfaceNoteEl) {
      const snapshot = illustrative
        ? undefined
        : SURFACE_OBSERVED_BY_BODY.get(name);
      const seen = SURFACE_SEEN_BY_BODY.get(name);
      const half = HALF_SHAPE_BY_BODY.get(name);
      const plain = isPlainSurface(cfg);
      surfaceNoteEl.hidden = !snapshot && !seen && !half && !plain;
      surfaceNoteEl.textContent = snapshot
        ? [
            t('bi.surfaceNote', {
              date: formatIsoDay(snapshot.day, getLocale(), intlLocale()),
            }),
            snapshot.filled ? t('bi.surfaceNote.filled') : '',
          ]
            .filter(Boolean)
            .join(' ')
        : seen
          ? [
              t(
                seen.flyby ? 'bi.surfaceNote.seen' : 'bi.surfaceNote.seenLong',
                {
                  share: new Intl.NumberFormat(intlLocale(), {
                    style: 'percent',
                  }).format(seen.share),
                  probe: seen.alsoProbe
                    ? new Intl.ListFormat(intlLocale(), {
                        type: 'conjunction',
                      }).format([seen.probe, seen.alsoProbe])
                    : seen.probe,
                  date: seen.flyby
                    ? formatIsoDay(seen.flyby, getLocale(), intlLocale())
                    : '',
                }
              ),
              t(
                seen.rest === 'edges'
                  ? 'bi.surfaceNote.restEdges'
                  : 'bi.surfaceNote.rest'
              ),
            ].join(' ')
          : half
            ? t('bi.surfaceNote.halfShape', {
                probe: half.probe,
                date: formatIsoDay(half.flyby, getLocale(), intlLocale()),
              })
            : plain
              ? t(
                  MEASURED_TINT_BODIES.has(name)
                    ? 'bi.surfaceNote.measured'
                    : 'bi.surfaceNote.plain'
                )
              : '';
    }

    // Crédit du modèle de forme affiché. Il n'existait que dans la configuration et dans le
    // fichier glTF : nulle part où un visiteur le voit, alors que la politique ISAS/JAXA exige
    // de citer la source (et les modifications) de tout usage de ses données.
    if (creditEl) {
      // La langue ACTIVE, repli anglais. Ce code choisissait entre `fr` et `en` seulement : un
      // visiteur espagnol ou portugais lisait le crédit en anglais alors que sa traduction était
      // dans la fiche (vu le 2026-10-04 en différant ce texte).
      const locale = getLocale();
      const credit = cfg.model?.credit[locale] ?? cfg.model?.credit.en;
      const colour =
        cfg.model?.colourSource?.[locale] ?? cfg.model?.colourSource?.en;
      // La carte de couleur est une donnée tierce elle aussi : citée à côté de la forme.
      // Le deux-points vient du dictionnaire (`bi.creditLine`) : il était écrit ici avec une
      // espace avant, c'est-à-dire la typographie FRANÇAISE, servie aussi à l'anglais.
      const line = (label: string, value: string): string =>
        t('bi.creditLine', { label, value });
      creditEl.textContent = credit
        ? `${line(t('bi.modelCredit'), credit)}${colour ? ` · ${line(t('bi.colourCredit'), colour)}` : ''}`
        : '';
      creditEl.hidden = !credit;
    }

    // Lien « En savoir plus » — article Wikipédia dans la langue courante (realData.wiki).
    const wiki = cfg.realData.wiki;
    // L'hôte autorisé DÉPEND de la langue, et cette liste est la seule qui décide : oublier
    // d'y ajouter `es.wikipedia.org` aurait supprimé le lien sans un mot, ce que
    // `safeExternalUrl` fait par construction (c'est sa raison d'être).
    const wikiUrl = safeExternalUrl(
      wiki?.[getLocale()] ?? wiki?.en,
      WIKIPEDIA_HOSTS
    );
    if (wikiUrl) {
      moreEl.href = wikiUrl;
      moreEl.rel = 'noopener noreferrer';
      moreEl.target = '_blank';
      moreEl.textContent = t('bi.more');
      moreEl.hidden = false;
    } else {
      moreEl.hidden = true;
    }

    // Fond d'en-tête : la texture de surface du corps (plus petite résolution disponible,
    // déjà en cache navigateur puisque chargée pour le mesh) derrière un dégradé sombre.
    const surface = cfg.textures?.surface;
    const resolutions = cfg.textureResolutions.surface;
    const res = resolutions?.[resolutions.length - 1];
    // L'ATLAS d'un modèle (67P) n'est pas une image de la surface mais ses îles dépliées côte à
    // côte : en fond d'en-tête, il ne montrerait rien du corps.
    if (surface && res && cfg.model?.atlas !== true) {
      panel.style.setProperty(
        '--bi-hero',
        `url("${TEXTURE_SETTINGS.basePath}${surface}_${res}.jpg")`
      );
      panel.classList.add('has-hero');
    } else {
      panel.classList.remove('has-hero');
      panel.style.removeProperty('--bi-hero');
    }

    if (triggerBtn) triggerBtn.hidden = false;
  };

  /**
   * Le texte long de la fiche (description, raisons, crédits, lien) arrive à la PREMIÈRE
   * ouverture, dans la langue active (`config/cardText.ts`). La fiche se rend tout de suite avec
   * ce qu'elle a, puis une seconde fois si des blocs ont été reposés : jamais pour rien, puisque
   * le chargement rend le nombre de blocs touchés. Un échec réseau laisse la fiche sans ce texte,
   * et la prochaine ouverture réessaie.
   */
  const refreshWhenCardTextArrives = (): void => {
    void loadCardText(getLocale())
      .then((count) => {
        if (count > 0 && currentName) render(currentName);
      })
      .catch(() => undefined);
  };

  const show = (name: string): void => {
    const cfg = CONFIGS.get(name);
    // Corps sans fiche (skybox, sans données) : ne pas ouvrir de surface vide.
    if (!cfg || cfg.kind === 'skybox' || !cfg.realData) {
      hide();
      return;
    }
    currentName = name;
    render(name);
    refreshWhenCardTextArrives();
    // La sélection ouvre la fiche : sur toutes tailles, la surface s'affiche (elle est
    // désormais compacte et n'occulte pas la scène). L'utilisateur peut la fermer.
    coordinator?.requestOpen('body-info');
    compact = narrowQuery.matches;
    renderCompact();
    setVisible(true);
    adoptOrphanedFocus();
    // Neuf corps : on repart d'un bloc live masqué (updateLive le remplira à la frame
    // suivante en Explo) pour ne pas laisser la distance du corps précédent. Même règle pour
    // la provenance de la position, qui décrivait l'autre corps.
    liveEl.hidden = true;
    updatePosition(null);
  };

  // Changement de langue : re-rend la fiche du corps courant (noms, sous-titre, stats,
  // description) même si elle est momentanément fermée — son contenu reste ainsi à jour pour
  // sa prochaine réouverture. Le bloc live se réactualise seul à la frame suivante.
  onLocaleChange(() => {
    renderCompact();
    if (currentName) render(currentName);
    updatePosition(lastPosition);
    refreshWhenCardTextArrives();
  });
  // Mode daltonien basculé : recolore l'accent de la fiche du corps courant.
  onAccentChange(() => {
    if (currentName) render(currentName);
  });
  // Système d'unités basculé (métrique/impérial) : reformate les stats affichées.
  onUnitSystemChange(() => {
    if (currentName) render(currentName);
    updatePosition(lastPosition);
  });

  const updateLive = (sceneDist: number | null): void => {
    if (!visible || sceneDist === null) {
      liveEl.hidden = true;
      return;
    }
    const km = sceneUnitsToKm(sceneDist);
    liveDist.textContent = formatLiveDistance(km);
    liveLt.textContent = formatLightTime(km);
    liveEl.hidden = false;
  };

  function updatePosition(view: PositionProvenanceView | null): void {
    lastPosition = view;
    if (!positionEl || !positionSource || !positionError) return;
    if (!view) {
      positionEl.hidden = true;
      return;
    }
    const text = formatPositionProvenance(view);
    // Écrire seulement ce qui change : appelé à la cadence de l'horloge de la scène.
    if (positionSource.textContent !== text.source)
      positionSource.textContent = text.source;
    if (positionError.textContent !== text.error)
      positionError.textContent = text.error;
    if (positionOffset) {
      if (positionOffset.textContent !== (text.offset ?? ''))
        positionOffset.textContent = text.offset ?? '';
      if (positionOffset.hidden !== (text.offset === null))
        positionOffset.hidden = text.offset === null;
    }
    positionEl.hidden = false;
  }

  return {
    show,
    hide,
    updateLive,
    updatePosition,
    currentBody: () => currentName,
  };
}

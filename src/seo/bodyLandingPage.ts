/**
 * PAGES D'ATTERRISSAGE PAR CORPS — le seul levier d'audience qui restait.
 *
 * L'application est une URL unique : `?body=jupiter` est un paramètre, pas une route. Un
 * moteur de recherche ne peut donc classer qu'UN sujet pour tout le site, alors que le
 * catalogue en contient une cinquantaine. Ce module transforme chaque corps en une vraie page
 * indexable — titre, description, canonique, contenu textuel propre — qui ouvre la scène
 * directement sur ce corps.
 *
 * Trois contraintes ont dicté la forme, et il vaut mieux les connaître avant de la changer :
 *
 *   1. **Ce sont des FICHIERS statiques, pas des routes.** `dist/jupiter/index.html` est servi
 *      par Firebase avant la réécriture SPA `** → /index.html`. Aucun changement d'hébergement
 *      n'est nécessaire, et une page de corps ne peut pas porter `?body=` dans son URL.
 *   2. **Pas de script en ligne.** La CSP du projet est `script-src 'self'` sans
 *      `unsafe-inline` : impossible d'injecter le corps courant par un `<script>` généré. C'est
 *      le CHEMIN qui porte l'information, lu par `core/permalink.ts::bodyFromPathname`.
 *   3. **Du contenu réel, pas une coquille.** Cinquante pages quasi identiques seraient du
 *      contenu pauvre et dupliqué. Chacune porte donc la description du catalogue et les
 *      données mesurées de ce corps — la même matière que la fiche de l'application.
 *
 * Module PUR : il transforme du HTML et des données en HTML. L'écriture des fichiers vit dans
 * le plugin Vite (`vite.config.ts`), pour que tout ce qui décide quelque chose soit testable
 * sans build.
 */
import { elideFrench } from '@/core/frenchElision';
import { frenchSpacing, frenchSpacingHtml } from '@/build/frenchSpacing';
import { bodyFigure } from '@/config/bodyFigure';
import type { Figure } from '@/core/ellipsoid';
import {
  articleOrbitOf,
  bodyTitleKey,
  flattenBodies,
  modelPath,
} from '@/config/catalog';
import { formatIsoDay } from '@/core/dateText';
import { RING_STRUCTURES } from '@/config/ringStructures';
import type {
  CelestialBodyConfig,
  CelestialConfig,
  FactField,
  FactMethod,
  TextureQuality,
} from '@/types';
import {
  bodyFact,
  citationOrder,
  displayedAbsoluteUncertainty,
  displayedUncertainty,
  oneBarTemperatureGap,
  surfacePressureDisplay,
} from '@/core/bodyFacts';
import { factSource } from '@/config/factSourceRegistry';
import {
  gravityLabelKey,
  radiusLabelKey,
  rotationLabelKey,
  temperatureLabelKey,
} from '@/core/factQuantity';
import { KM_PER_AU } from '@/core/ScaleService';
import interiors from '@/config/interiorIndex.json';
import { layerMeasure, type Interior } from '@/core/interior';
import fallenIndex from '@/config/meteoriteOriginIndex.json';
import returnedSamples from '@/config/returnedSampleIndex.json';
import {
  sampleAmount,
  sampleHomes,
  samplesOf,
  sampleTotals,
  fallenText,
  type FallenPieces,
  type ReturnedSample,
} from '@/core/returnedSamples';
import { distanceDecimals, radiusQuantity } from '@/core/units';
import { CARD_HEIGHT, CARD_WIDTH } from './socialCard';
import { messages } from '@/i18n/allDictionaries';
import {
  HTML_LANG,
  INTL_LOCALE,
  LOCALES,
  LOCALE_PATH,
  type Locale,
} from '@/i18n/locales';
import { displayGain } from '@/config/displayAlbedo';
import { HALF_TURN_SURFACE_MAPS } from '@/config/mapOrientation';

export interface BodyFact {
  label: string;
  value: string;
  /** Numéro de la source dans la liste de la page (absent pour « Orbits »). */
  source?: number;
  method?: FactMethod;
}

/** Une source citée par la page, numérotée comme les renvois des faits. */
export interface BodySource {
  index: number;
  text: string;
  url: string;
}

/**
 * De quoi PEINDRE la vignette de partage de ce corps — la matière première que le plugin de
 * build passe à `socialCard.ts`. Décidée ici, dans le module pur, pour la même raison que tout
 * le reste : ce qui décide quelque chose doit être testable sans build.
 */
export interface BodyVisual {
  /**
   * Carte équirectangulaire de la surface, chemin depuis la racine du dépôt, ou `null` pour un
   * corps sans texture locale.
   */
  surface: string | null;
  /** L'image de surface est livrée tournée d'un demi-tour (`config/mapOrientation.ts`). */
  surfaceHalfTurn: boolean;
  /** Teinte de repli, en composantes 0-255 — utilisée quand `surface` est `null`. */
  fallback: [number, number, number];
  /** Le corps ÉMET sa lumière (étoile) : pas de terminateur, un assombrissement centre-bord. */
  emissive: boolean;
  /**
   * Anneau à peindre, ou `null`. Les rayons viennent du CATALOGUE (`config.ring`) : la vignette
   * décrit la même représentation que la scène 3D, elle n'en invente pas une seconde.
   */
  ring: BodyRingVisual | null;
  /**
   * Modèle de forme (glTF binaire), chemin depuis la racine du dépôt, ou `null`.
   *
   * Prend le pas sur la sphère quand il existe : un petit corps n'a pas de mosaïque
   * équirectangulaire publiée, donc sa vignette sphérique n'était qu'une bille de la teinte de
   * repli. Ce qui l'identifie est sa SILHOUETTE, et elle est ici. Cf. `renderShape`.
   */
  model: string | null;
  /**
   * Gain de luminosité de la surface (`config/displayAlbedo.ts`), celui que l'application
   * applique à la texture ou à la couleur cuite : la vignette montre ce que montre la scène.
   */
  displayGain: number;
  /**
   * L'ellipsoïde publié du corps (`config/bodyFigure`, ligne 45.3), ou `null` pour une sphère :
   * la vignette de Saturne est aplatie comme Saturne l'est dans la scène.
   */
  figure: Figure | null;
}

export interface BodyRingVisual {
  /** Identifiant du profil mesuré (`config/measuredRing`). */
  profile: string;
  /** Rayon équatorial du corps, km. */
  radiusKm: number;
  /** Rayon interne, en rayons du corps. */
  innerRadius: number;
  /** Rayon externe, en rayons du corps. */
  outerRadius: number;
}

/**
 * Repli quand le catalogue ne déclare aucune couleur : un gris moyen neutre. Surtout pas du
 * noir — sur un fond spatial la sphère disparaîtrait, et une vignette vide se partage mal.
 */
const NEUTRAL_FALLBACK: [number, number, number] = [154, 154, 154];

/** Du plus petit au plus grand — sert à choisir « la plus petite disponible » sans deviner. */
const RESOLUTION_ORDER: readonly TextureQuality[] = ['1k', '2k', '4k', '8k'];

/**
 * Résolution de texture à charger pour une vignette.
 *
 * Le disque fait 440 px : au centre, un pixel écran couvre environ 0,4° de longitude, ce qu'une
 * carte 2k (0,18°/texel) sature déjà largement. Charger la 8k d'une planète ne changerait rien
 * à l'image et coûterait cinquante décodages inutiles au build. On prend donc la 2k quand elle
 * existe, la 1k sinon (cinq lunes n'ont que celle-là), et à défaut la plus petite disponible —
 * jamais la première du tableau, dont l'ordre est une convention d'affichage, pas un contrat.
 */
export function pickSurfaceResolution(
  available: readonly TextureQuality[] | undefined
): TextureQuality | null {
  if (!available || available.length === 0) return null;
  if (available.includes('2k')) return '2k';
  if (available.includes('1k')) return '1k';
  return (
    [...available].sort(
      (a, b) => RESOLUTION_ORDER.indexOf(a) - RESOLUTION_ORDER.indexOf(b)
    )[0] ?? null
  );
}

/** `0x9b6a45` → `[155, 106, 69]`. */
function rgbFromHex(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

/** Ce qu'il faut pour dessiner ce corps : sa carte de surface, sa couleur, son éclairage. */
export function bodyVisual(
  config: CelestialBodyConfig,
  bodyName: string
): BodyVisual {
  const resolution = pickSurfaceResolution(config.textureResolutions?.surface);
  const base = config.textures?.surface;
  return {
    surfaceHalfTurn: HALF_TURN_SURFACE_MAPS.has(bodyName),
    surface:
      base && resolution
        ? `public/assets/textures/${base}_${resolution}.jpg`
        : null,
    fallback:
      config.fallbackColor === undefined
        ? NEUTRAL_FALLBACK
        : rgbFromHex(config.fallbackColor),
    emissive: config.kind === 'star',
    ring: bodyRingVisual(config),
    // Le chemin du catalogue est une URL servie (`/assets/...`) ; ici il faut un chemin de
    // DÉPÔT, parce que la vignette est fabriquée au build, avant qu'aucun serveur n'existe.
    model: config.model
      ? `public${modelPath(bodyName, config.model.resolutions.includes('2k') ? '2k' : config.model.resolutions[0]!, config.model.edition)}`
      : null,
    displayGain: displayGain(bodyName),
    figure: bodyFigure(bodyName, config.realData?.radiusKm),
  };
}

/**
 * L'anneau du corps, s'il est dessiné depuis des mesures. Ceux d'Uranus, de Jupiter, de Quaoar, de Chariklo et de Chiron n'y sont
 * pas : trop fins ou trop faibles pour une vignette.
 */
function bodyRingVisual(config: CelestialBodyConfig): BodyRingVisual | null {
  const structure = config.ring && RING_STRUCTURES[config.ring.profile];
  if (!config.ring || !structure?.measured) return null;
  if (structure.measured.faint || structure.measured.several) return null;
  return {
    profile: structure.measured.profile,
    radiusKm: structure.planetRadiusKm,
    innerRadius: config.ring.innerRadius,
    outerRadius: config.ring.outerRadius,
  };
}

/**
 * Ce que toute page d'atterrissage réécrit dans `index.html` — corps ou éclipse. Le reste de
 * chaque type de page (faits, vignette à peindre, événement) vit dans son propre module.
 */
export interface LandingPage {
  title: string;
  description: string;
  heading: string;
  canonical: string;
  image: string;
  imageAlt: string;
}

export interface BodyPage extends LandingPage {
  /**
   * Chemin d'URL, en minuscules — `jupiter`, ou `es/jupiter` pour une langue non anglaise.
   * C'est aussi le dossier écrit dans `dist/`.
   */
  slug: string;
  /** Clé du corps dans le catalogue, indépendante de la langue : elle nomme la vignette. */
  body: string;
  locale: Locale;
  displayName: string;
  /** L'article dont vient l'orbite, quand ce n'est pas le JPL (`articleOrbitOf`). */
  article?: string;
  /** Le dernier jour d'un monde qui n'existe plus, écrit dans la langue de la page (`lifespan`). */
  until?: string;
  /** Sa place vient de photos de la sonde `article`, pas d'un article (Dactyle, `publishedOrbit.photos`). */
  photos?: true;
  summary: string;
  facts: BodyFact[];
  /** Sources primaires des faits, dans l'ordre de leurs numéros. */
  sources: BodySource[];
  /**
   * Les missions que l'archive du PDS déclare pour ce corps, chacune liée à sa page
   * (`missionPages.ts`, 2026-10-04). Vide pour un corps qu'aucune mission ne vise.
   */
  missions: { name: string; href: string }[];
  /**
   * Les événements de ce corps, fragment HTML déjà échappé : ses survols (`flybyPages.ts`,
   * 2026-10-12) puis ses mises en orbite (`orbitInsertionPages.ts`, lot 49), ses périhélies
   * (`perihelionPages.ts`, lot 69) et ses contacts (`surfaceContactPages.ts`). Vide pour un corps
   * qu'aucune sonde suivie n'a survolé, ni mis en orbite, ni touché.
   */
  events: string;
  canonical: string;
  /**
   * Vignette de partage PROPRE à ce corps. Les cinquante et une pages partageaient jusqu'ici
   * une vieille capture générique de la vue d'ensemble : un lien vers Titan montrait le Soleil.
   * Pour un site qui vit du partage, c'est l'image qui décide du clic.
   *
   * Hors de `/assets/` volontairement : Firebase y applique un cache immuable d'un an, et ces
   * fichiers-ci portent un nom STABLE (`/social/titan.jpg`) que chaque régénération réécrit.
   * Un an de cache sur une URL qui change de contenu, c'est une vignette périmée qu'on ne peut
   * plus corriger.
   */
  image: string;
  imageAlt: string;
  /** De quoi peindre cette vignette au build — voir `socialCard.ts`. */
  visual: BodyVisual;
}

/** Échappement HTML — tout ce qui vient du catalogue traverse ceci. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const NBSP = '\u202f';

/** Séparateur de milliers fin ; le séparateur décimal vient de la langue. */
export function formatNumber(
  value: number,
  decimals = 0,
  locale: Locale = 'en'
): string {
  const fixed = value.toFixed(decimals);
  const [whole, fraction] = fixed.split('.');
  const grouped = (whole ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return fraction === undefined
    ? grouped
    : `${grouped}${PAGE_MARKS[locale].decimal}${fraction}`;
}

const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Masse en notation scientifique, exposant en vrais chiffres suscrits : `1.90 × 10²⁷ kg`. */
export function formatMass(kilograms: number, locale: Locale = 'en'): string {
  const exponent = Math.floor(Math.log10(Math.abs(kilograms)));
  const mantissa = kilograms / 10 ** exponent;
  const digits = [...String(exponent)]
    .map((d) => SUPERSCRIPTS[Number(d)] ?? d)
    .join('');
  return `${formatNumber(mantissa, 2, locale)} × 10${digits} kg`;
}

/**
 * LES LIBELLÉS DE FAITS D'UNE PAGE, dans les quatre langues — et pourquoi ils ne sont PAS ceux
 * du dictionnaire de l'application.
 *
 * L'intention première était de les lire dans `i18n/locales` (une seule source pour un même
 * mot). La MESURE l'a corrigée : quatre libellés y sont écrits autrement, parce qu'une fiche
 * d'application a une colonne étroite là où une page a de la place — « Gravity » contre
 * « Surface gravity », « Mean distance (Sun) » contre « Mean distance from the Sun ». Les
 * reprendre aurait réécrit l'anglais de 57 pages indexées ET de 34 vignettes de partage, pour un
 * lecteur qui n'y gagne rien. L'anglais ci-dessous est donc EXACTEMENT celui d'avant le lot 20,
 * et c'est l'empreinte des documents générés qui le tient : une vignette modifiée le dirait.
 */
const FACT_LABELS = {
  orbits: {
    en: 'Orbits',
    fr: 'En orbite autour de',
    es: 'Orbita a',
    'pt-BR': 'Orbita',
  },
  radius: { en: 'Radius', fr: 'Rayon', es: 'Radio', 'pt-BR': 'Raio' },
  mass: { en: 'Mass', fr: 'Masse', es: 'Masa', 'pt-BR': 'Massa' },
  gravity: {
    en: 'Surface gravity',
    fr: 'Gravité de surface',
    es: 'Gravedad en la superficie',
    'pt-BR': 'Gravidade na superfície',
  },
  distanceFromParent: {
    en: 'Mean distance from {parent}',
    fr: 'Distance moyenne à {parent}',
    es: 'Distancia media a {parent}',
    'pt-BR': 'Distância média a {parent}',
  },
  distanceFromSun: {
    en: 'Mean distance from the Sun',
    fr: 'Distance moyenne au Soleil',
    es: 'Distancia media al Sol',
    'pt-BR': 'Distância média ao Sol',
  },
  orbitalPeriod: {
    en: 'Orbital period',
    fr: 'Période orbitale',
    es: 'Periodo orbital',
    'pt-BR': 'Período orbital',
  },
  axialTilt: {
    en: 'Axial tilt',
    fr: 'Inclinaison axiale',
    es: 'Inclinación axial',
    'pt-BR': 'Inclinação axial',
  },
  knownMoons: {
    en: 'Known moons',
    fr: 'Lunes connues',
    es: 'Lunas conocidas',
    'pt-BR': 'Luas conhecidas',
  },
} as const;

/** Un libellé de fait, dans une langue. */
function factLabel(key: keyof typeof FACT_LABELS, locale: Locale): string {
  return FACT_LABELS[key][locale];
}

/**
 * Les décimales qu'écrit la source, plafonnées : « 27 km » reste 27 et non « 27,0 », comme
 * sur la fiche, dont le formateur n'ajoute jamais de zéro (`maximumFractionDigits`).
 */
const publishedDecimals = (value: number, max: number): number =>
  Math.min(max, (String(value).split('.')[1] ?? '').length);

/**
 * Un INTERVALLE publié (lot 51), même forme que la fiche : « 19,1 à 20,3 km ». `null` pour un
 * champ dont aucune source n'écrit d'intervalle : la page ne publie pas une forme non relue.
 */
function rangeFact(
  field: FactField,
  range: { min: number; max: number },
  locale: Locale,
  dict: (typeof messages)[Locale]
): { label: string; value: string } | null {
  const span = (max: number): string =>
    dict['stat.range']
      .replace(
        '{min}',
        formatNumber(range.min, publishedDecimals(range.min, max), locale)
      )
      .replace(
        '{max}',
        formatNumber(range.max, publishedDecimals(range.max, max), locale)
      );
  switch (field) {
    case 'scaleHeightKm':
      return { label: dict['stat.scaleHeight'], value: `${span(1)} km` };
    case 'meanMolecularWeight':
      return {
        label: dict['stat.meanMolecularWeight'],
        value: `${span(2)} g/mol`,
      };
    case 'windSpeedMs':
      return { label: dict['stat.winds'], value: `${span(0)}\u00a0m/s` };
    default:
      return null;
  }
}

/** Ordre des faits sur la page publique d'un corps. */
const PAGE_FACT_ORDER: readonly FactField[] = [
  'radiusKm',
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
  'distanceAU',
  'orbitPeriodDays',
  'rotationPeriod',
  'axialTilt',
  'moonCount',
];

/**
 * Les noms de mois, ecrits ici plutot que lus dans `Intl`.
 *
 * Une page statique doit rendre le MEME octet a chaque build, sur n'importe quelle machine :
 * `Intl.DateTimeFormat` depend des donnees ICU du moteur, et un changement de version ferait
 * bouger 444 pages sans qu'aucune source ait change. L'empreinte des documents generes
 * l'attraperait, mais apres coup et sans en donner la raison.
 */
const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;
const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;
const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

/**
 * La ponctuation des nombres et les mots de date, PAR LANGUE.
 *
 * Tout ceci etait ecrit en dur avec le commentaire « la page est statique et servie en anglais ».
 * Depuis le lot 20 il y a quatre langues de pages, donc le point decimal anglais servi a un
 * lecteur hispanophone serait une valeur mille fois fausse a la lecture.
 */
const PAGE_MARKS: Record<
  Locale,
  { decimal: string; months: readonly string[] }
> = {
  en: {
    decimal: '.',
    months: MONTHS_EN,
  },
  fr: { decimal: ',', months: MONTHS_FR },
  es: { decimal: ',', months: MONTHS_ES },
  'pt-BR': { decimal: ',', months: MONTHS_PT },
};

/** `2026-08` → « August 2026 » / « août 2026 » / « agosto de 2026 ». */
function formatAsOf(asOf: string, locale: Locale = 'en'): string {
  const [year, month] = asOf.split('-').map(Number);
  if (!month) return String(year);
  const name = PAGE_MARKS[locale].months[month - 1]!;
  // L'anglais et le français juxtaposent, l'espagnol et le portugais lient par « de ».
  return locale === 'es' || locale === 'pt-BR'
    ? `${name} de ${year}`
    : `${name} ${year}`;
}

const YEARS: Readonly<Record<Locale, string>> = {
  en: 'years',
  fr: 'ans',
  es: 'años',
  'pt-BR': 'anos',
};

function formatRotation(hours: number, locale: Locale = 'en'): string {
  const dict = messages[locale];
  if (hours < 1)
    return `${formatNumber(hours * 60, 1, locale)} ${locale === 'es' || locale === 'pt-BR' ? 'minutos' : 'minutes'}`;
  return hours < 48
    ? `${formatNumber(hours, 2, locale)} ${dict['unit.hours']}`
    : `${formatNumber(hours / 24, hours / 24 < 10 ? 2 : 1, locale)} ${dict['unit.days']}`;
}

/**
 * Faits sourcés de ce corps. La décision de ce qui s'affiche vient de `core/bodyFacts.ts`,
 * partagée avec la fiche de l'application. Un champ non affichable (déclaré inconnu, pas encore
 * sourcé, hors sujet) est simplement OMIS : une page statique qui aligne des marques « n/a »
 * n'apprend rien, alors que la fiche de l'application, elle, affiche la raison.
 */
export function bodyFacts(
  config: CelestialBodyConfig,
  parentDisplayName?: string,
  locale: Locale = 'en'
): BodyFact[] {
  return bodyFactsWithSources(config, parentDisplayName, locale).facts;
}

function bodyFactsWithSources(
  config: CelestialBodyConfig,
  parentDisplayName?: string,
  locale: Locale = 'en'
): { facts: BodyFact[]; sources: BodySource[] } {
  // LES LIBELLES VIENNENT DU DICTIONNAIRE DE L'APPLICATION, jamais d'un second jeu de chaines.
  // Ils etaient ecrits en dur ici (`'Radius'`, `'Mass'`…) alors que `locales.ts` portait deja
  // `stat.radius` et `stat.mass` : deux verites a tenir pour le meme mot, et c'est la derive que
  // ce depot corrige partout ailleurs. Une seule source, et la page devient traduisible sans un
  // mot de plus.
  const dict = messages[locale];
  const facts: BodyFact[] = [];
  if (!config.realData) return { facts, sources: [] };
  const entries = PAGE_FACT_ORDER.map((field) => bodyFact(config, field));
  const citations = citationOrder(entries);

  if (parentDisplayName) {
    // Le libellé et le nom se lisent d'un trait : « En orbite autour d’ » devant Uranus, « de » devant Neptune.
    const read = `${factLabel('orbits', locale)} ${parentDisplayName}`;
    const elided = locale === 'fr' ? elideFrench(read) : read;
    facts.push({
      label: elided.slice(0, -parentDisplayName.length).trimEnd(),
      value: parentDisplayName,
    });
  }
  for (const entry of entries) {
    if (entry.status !== 'value') continue;
    // Les pages publiques ne décrivent que des corps du catalogue, dont les faits sont des
    // nombres ou, depuis le lot 51, des INTERVALLES publiés (l'atmosphère de Neptune) : les
    // faits DATÉS et les NOMS n'existent que pour la couche instrument, dont la page a son
    // propre module. Le filtre est explicite plutôt que supposé.
    if (entry.value.kind === 'range') {
      const range = rangeFact(entry.field, entry.value, locale, dict);
      if (!range) continue;
      facts.push({
        ...range,
        source: citations.get(entry.provenance.source),
        method: entry.provenance.method,
      });
      continue;
    }
    if (entry.value.kind === 'latitudeBands') {
      if (entry.field !== 'windSpeedMs') continue;
      const ms = (v: number) => `${formatNumber(v, 0, locale)}\u00a0m/s`;
      facts.push({
        label: dict['stat.winds'],
        value: dict['stat.windBands']
          .replace('{below}', ms(entry.value.belowMaxMs))
          .replace('{lat}', formatNumber(entry.value.belowLatDeg, 0, locale))
          .replace('{above}', ms(entry.value.aboveMaxMs)),
        source: citations.get(entry.provenance.source),
        method: entry.provenance.method,
      });
      continue;
    }
    if (entry.value.kind !== 'number') continue;
    const v = entry.value.value;
    let label: string;
    let value: string;
    switch (entry.field) {
      case 'radiusKm':
        // Décimales selon l'ordre de grandeur, même règle que la fiche de l'application. Sans
        // elle Bennu, 242 mètres de rayon, annonçait « 0 km » sur sa page ET sur sa vignette.
        // La sphère d'une géante est le niveau de 1 bar (`core/factQuantity.ts`), comme sur la fiche.
        label =
          radiusLabelKey(entry.provenance) === 'stat.radius1Bar'
            ? dict['stat.radius1Bar']
            : factLabel('radius', locale);
        {
          const radius = radiusQuantity(v);
          value = `${formatNumber(radius.value, distanceDecimals(radius.value), locale)} ${radius.unit}`;
        }
        break;
      case 'massKg':
        label = factLabel('mass', locale);
        value = formatMass(v, locale);
        break;
      case 'gravity':
        // « Gravité de surface » ne vaut pas pour une géante, qui n'a pas de sol.
        label =
          gravityLabelKey(entry.provenance) === 'stat.gravity1Bar'
            ? dict['stat.gravity1Bar']
            : factLabel('gravity', locale);
        value = `${formatNumber(v, v < 0.1 ? 4 : 2, locale)} m/s²`;
        break;
      case 'meanTempC':
        // Le libellé suit la grandeur que la source déclare (`core/factQuantity.ts`), comme sur
        // la fiche : la Terre a une moyenne, Jupiter une moyenne à 1 bar, le Soleil une
        // température effective, Encelade une température de surface.
        label = dict[temperatureLabelKey(entry.provenance)];
        value = `${formatNumber(v, 0, locale)} °C`;
        break;
      case 'distanceAU':
        // Demi-grand axe mesuré depuis le PARENT pour un satellite : la page de Titan annonçait
        // « Distance from the Sun: 0.008 AU », soit sa distance à Saturne sous le mauvais libellé.
        if (parentDisplayName) {
          label = factLabel('distanceFromParent', locale).replace(
            '{parent}',
            parentDisplayName
          );
          // Même règle de décimales que le rayon : Dimorphos est à 1,152 km de Didymos, et un
          // arrondi à l'entier annonçait « 1 km ».
          const km = v * KM_PER_AU;
          value = `${formatNumber(km, distanceDecimals(km), locale)} km`;
        } else {
          label = factLabel('distanceFromSun', locale);
          value = `${formatNumber(v, 3, locale)} ${dict['unit.au']}`;
        }
        break;
      case 'orbitPeriodDays':
        label = factLabel('orbitalPeriod', locale);
        // Sedna met onze mille ans : au-delà de cent mille jours, le compte en jours ne dit plus rien à personne.
        value =
          v < 1e5
            ? `${formatNumber(v, v < 10 ? 2 : 0, locale)} ${dict['unit.days']}`
            : `${formatNumber(v / 365.25, 0, locale)} ${YEARS[locale]}`;
        break;
      case 'rotationPeriod':
        // Sidérale, synodique ou neutre selon ce que la source déclare (`core/factQuantity.ts`).
        label = dict[rotationLabelKey(entry.provenance)];
        value = formatRotation(v, locale);
        break;
      case 'axialTilt':
        label = factLabel('axialTilt', locale);
        value = `${formatNumber((v * 180) / Math.PI, 1, locale)}°`;
        break;
      case 'moonCount':
        label = factLabel('knownMoons', locale);
        value = formatNumber(v, 0, locale);
        break;
      // L'atmosphère d'une géante (lot 51), mêmes formes que la fiche de l'application.
      case 'temperature1BarK':
      case 'temperature01BarK': {
        label =
          dict[
            entry.field === 'temperature1BarK'
              ? 'stat.temperature1Bar'
              : 'stat.temperature01Bar'
          ];
        value = `${formatNumber(v, 0, locale)}\u00a0K (${formatNumber(v - 273.15, 0, locale)}\u00a0°C)`;
        const gap =
          entry.field === 'temperature1BarK'
            ? oneBarTemperatureGap(config)
            : null;
        if (gap)
          value += ` (${dict['stat.temperature1BarGap']
            .replace('{value}', `${formatNumber(gap.tableC, 0, locale)} °C`)
            .replace('{gap}', formatNumber(gap.gapK, 2, locale))})`;
        break;
      }
      case 'density1BarKgM3':
        label = dict['stat.density1Bar'];
        value = `${formatNumber(v, publishedDecimals(v, 2), locale)} kg/m³`;
        break;
      case 'surfacePressureBar': {
        label = dict['stat.surfacePressure'];
        const pressure = surfacePressureDisplay(v);
        value = `${formatNumber(pressure.value, publishedDecimals(pressure.value, 3), locale)}\u00a0${pressure.unit}`;
        break;
      }
      case 'surfaceDensityKgM3':
        label = dict['stat.surfaceDensity'];
        value = `${formatNumber(v, publishedDecimals(v, 3), locale)}\u00a0kg/m³`;
        break;
      case 'scaleHeightKm':
        label = dict['stat.scaleHeight'];
        value = `${formatNumber(v, publishedDecimals(v, 1), locale)} km`;
        break;
      case 'meanMolecularWeight':
        label = dict['stat.meanMolecularWeight'];
        value = `${formatNumber(v, publishedDecimals(v, 2), locale)} g/mol`;
        break;
      default:
        // Faits propres à la couche instrument : jamais dans `PAGE_FACT_ORDER`, donc jamais ici.
        continue;
    }
    const uncertainty = displayedUncertainty(entry);
    if (uncertainty !== null)
      value += ` (± ${formatNumber(uncertainty * 100, 0, locale)} %)`;
    const angle = displayedAbsoluteUncertainty(entry);
    if (entry.field === 'axialTilt' && angle !== null)
      value += ` (± ${formatNumber((angle * 180) / Math.PI, 0, locale)}°)`;
    if (entry.provenance.asOf)
      value += ` (${dict['fact.asOf'].replace('{date}', formatAsOf(entry.provenance.asOf, locale))})`;
    facts.push({
      label,
      value,
      source: citations.get(entry.provenance.source),
      method: entry.provenance.method,
    });
  }

  const sources: BodySource[] = [];
  for (const [id, index] of citations) {
    const source = factSource(id);
    if (!source) throw new Error(`source inconnue du registre : ${id}`);
    sources.push({
      index,
      text: [
        `${source.publisher}, ${source.title}`,
        source.kind === 'preprint'
          ? dict['fact.kind.preprint']
          : source.journal,
        source.published?.slice(0, 4),
        dict['fact.accessed'].replace('{date}', source.accessed),
      ]
        .filter(Boolean)
        .join('. '),
      url: source.url,
    });
  }
  return { facts, sources };
}

/**
 * Coupe une description à la longueur utile d'une meta.
 *
 * Une PHRASE complète d'abord, un mot ensuite : couper au milieu d'une proposition
 * (« … Its Great… ») se lit mal dans un résultat de recherche, et c'est là que ce texte est
 * vu. On ne recule jusqu'à une fin de phrase que si elle garde l'essentiel du budget.
 */
export function trimForMeta(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '));
  if (lastSentence >= max * 0.5) return cut.slice(0, lastSentence + 1);
  // Seuil RELATIF au budget, pas absolu : écrit `> 40`, la règle du mot devenait inerte dès
  // qu'on demandait une coupe courte (le test l'a montré sur un budget de 20).
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace >= max * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Une page par corps SÉLECTIONNABLE — exactement l'ensemble que l'application sait ouvrir
 * (`flattenBodies` moins la skybox). Une page menant vers un corps qu'on ne peut pas
 * sélectionner serait une promesse non tenue.
 */
/**
 * Le texte de page qui n'est ni dans le dictionnaire ni dans le catalogue : les quatre phrases
 * propres a une page de corps. Ecrites ici, dans les quatre langues, parce qu'elles n'existent
 * que sur ces pages et que le dictionnaire de l'application n'a pas a les porter.
 */
const PAGE_TEXT = {
  /** Repli de description quand le catalogue n'en a pas pour ce corps. */
  fallbackDescription: {
    en: '{name} in an interactive 3D solar system, at its real position right now, from NASA/JPL ephemeris data.',
    fr: '{name} dans un système solaire 3D interactif, à sa position réelle en ce moment, à partir des éphémérides NASA/JPL.',
    es: '{name} en un sistema solar 3D interactivo, en su posición real en este momento, a partir de las efemérides NASA/JPL.',
    'pt-BR':
      '{name} em um Sistema Solar 3D interativo, na sua posição real neste momento, a partir das efemérides NASA/JPL.',
  },
  /** Phrase d'appel ajoutée APRÈS la troncature de la meta. */
  callToAction: {
    en: 'See {name} in 3D, at its real position right now.',
    fr: 'Voir {name} en 3D, à sa position réelle en ce moment.',
    es: 'Ver {name} en 3D, en su posición real en este momento.',
    'pt-BR': 'Veja {name} em 3D, na sua posição real neste momento.',
  },
  /** Texte alternatif de la vignette : ce que l'image MONTRE. Jamais « sphère » : un corps qui a un modèle y est dessiné avec sa forme. */
  imageAlt: {
    en: '{name}, 3D rendering by Galaxy',
    fr: '{name}, rendu 3D par Galaxy',
    es: '{name}, representación 3D de Galaxy',
    'pt-BR': '{name}, renderização 3D da Galaxy',
  },
  /** Le corps du bloc indexable, sous le canevas : d'où vient la place dessinée, puis ce que la vue permet. Aucun participe ne s'accorde avec {name} : « Vénus est montré » a été publié sur 84 pages. */
  placed: {
    en: '{name} is shown at its real position, computed from NASA/JPL ephemeris data.',
    fr: 'La vue montre {name} à sa position réelle, calculée à partir des éphémérides NASA/JPL.',
    es: 'La vista muestra {name} en su posición real, calculada a partir de las efemérides NASA/JPL.',
    'pt-BR':
      'A vista mostra {name} na sua posição real, calculada a partir das efemérides NASA/JPL.',
  },
  /** Un monde qui n'existe plus (ISON) : ni « en ce moment », ni « en direct ». `{article}` porte le jour de sa fin. */
  placedUntil: {
    en: '{name} no longer exists. The view shows it until {article}, at its real position, computed from NASA/JPL ephemeris data.',
    fr: '{name} n’existe plus. La vue montre ce monde jusqu’au {article}, à sa position réelle, calculée à partir des éphémérides NASA/JPL.',
    es: '{name} ya no existe. La vista muestra este mundo hasta el {article}, en su posición real, calculada a partir de las efemérides NASA/JPL.',
    'pt-BR':
      '{name} não existe mais. A vista mostra este mundo até {article}, na sua posição real, calculada a partir das efemérides NASA/JPL.',
  },
  callToActionUntil: {
    en: 'See {name} in 3D, until {article}.',
    fr: 'Voir {name} en 3D, jusqu’au {article}.',
    es: 'Ver {name} en 3D, hasta el {article}.',
    'pt-BR': 'Veja {name} em 3D, até {article}.',
  },
  /** La même phrase pour une lune placée d'après un article (`articleOrbitOf`) : rien n'y dit « position réelle ». */
  placedByArticle: {
    en: 'The view places {name} on an orbit based on a scientific article ({article}), not on NASA/JPL ephemeris data; its card gives the accuracy of that orbit at the date shown, or says that it is not measured.',
    fr: 'La vue place {name} sur une orbite établie d’après un article scientifique ({article}), et non d’après les éphémérides NASA/JPL ; sa fiche donne la précision de cette orbite à la date affichée, ou dit qu’elle n’est pas mesurée.',
    es: 'La vista sitúa a {name} en una órbita basada en un artículo científico ({article}), no en las efemérides NASA/JPL; su ficha da la precisión de esa órbita en la fecha mostrada, o dice que no está medida.',
    'pt-BR':
      'A vista coloca {name} em uma órbita baseada em um artigo científico ({article}), e não nas efemérides NASA/JPL; a sua ficha dá a precisão dessa órbita na data mostrada, ou diz que ela não foi medida.',
  },
  /** La phrase d'appel de ces lunes : jamais « en ce moment », leur place d'aujourd'hui peut être perdue. */
  articleCallToAction: {
    en: 'See {name} in 3D, on an orbit based on {article}.',
    fr: 'Voir {name} en 3D, sur une orbite établie d’après {article}.',
    es: 'Ver {name} en 3D, en una órbita basada en {article}.',
    'pt-BR': 'Veja {name} em 3D, em uma órbita baseada em {article}.',
  },
  /** Les deux mêmes phrases quand aucun article ne donne la place, et que Galaxy l'a mesurée sur les photos d'une sonde. */
  placedByPhotos: {
    en: 'The view places {name} on an orbit measured by Galaxy on pictures taken by {article}, not on NASA/JPL ephemeris data; its card says when that place is known, and when it is only a possibility.',
    fr: 'La vue place {name} sur une orbite que Galaxy a mesurée sur des photos de {article}, et non d’après les éphémérides NASA/JPL ; sa fiche dit quand cette place est connue, et quand elle n’est qu’une possibilité.',
    es: 'La vista sitúa a {name} en una órbita que Galaxy midió en fotos de {article}, no en las efemérides NASA/JPL; su ficha dice cuándo se conoce ese lugar y cuándo es solo una posibilidad.',
    'pt-BR':
      'A vista coloca {name} em uma órbita que a Galaxy mediu em fotos da {article}, e não nas efemérides NASA/JPL; a sua ficha diz quando esse lugar é conhecido e quando é só uma possibilidade.',
  },
  photosCallToAction: {
    en: 'See {name} in 3D, on an orbit based on pictures by {article}.',
    fr: 'Voir {name} en 3D, sur une orbite tirée des photos de {article}.',
    es: 'Ver {name} en 3D, en una órbita basada en fotos de {article}.',
    'pt-BR': 'Veja {name} em 3D, em uma órbita baseada em fotos da {article}.',
  },
  /** Ce que la vue permet. */
  intro: {
    en: 'The view opens on {name}; you can travel in time, switch between the educational overview and the true-scale voyage, and compare it with every other body of the solar system.',
    fr: 'La vue s’ouvre sur {name} ; vous pouvez voyager dans le temps, basculer entre la vue d’ensemble éducative et le voyage à vraie échelle, et le comparer à tous les autres corps du système solaire.',
    es: 'La vista se abre sobre {name}; puede viajar en el tiempo, alternar entre la vista general educativa y el viaje a escala real, y compararlo con todos los demás cuerpos del sistema solar.',
    'pt-BR':
      'A vista se abre sobre {name}; você pode viajar no tempo, alternar entre a visão geral educativa e a viagem em escala real, e compará-lo com todos os outros corpos do Sistema Solar.',
  },
  /** Titre de la liste des sources primaires. */
  sources: {
    en: 'Sources',
    fr: 'Sources',
    es: 'Fuentes',
    'pt-BR': 'Fontes',
  },
} as const;

/** Les trois noms qui prennent un article dans une phrase : « la vue s'ouvre sur la Lune », et non « sur Lune ». */
const NAME_WITH_ARTICLE: Readonly<
  Record<string, Partial<Record<Locale, string>>>
> = {
  sun: { en: 'the Sun', fr: 'le Soleil', es: 'el Sol', 'pt-BR': 'o Sol' },
  earth: { fr: 'la Terre', es: 'la Tierra', 'pt-BR': 'a Terra' },
  moon: { en: 'the Moon', fr: 'la Lune', es: 'la Luna', 'pt-BR': 'a Lua' },
};

/** Le nom d'un corps tel qu'il s'écrit au milieu d'une phrase. */
const nameInSentence = (
  body: string,
  locale: Locale,
  displayName: string
): string => NAME_WITH_ARTICLE[body]?.[locale] ?? displayName;

/** Les couches du monde, comme dans la coupe de la fiche (lot 35) : même titre, mêmes phrases, mêmes sources. */
function interiorSection(body: string, locale: Locale): string {
  const world = (interiors.worlds as unknown as Record<string, Interior>)[body];
  if (!world) return '';
  const dictionary = messages[locale] as Record<string, string>;
  const text = (key: string, vars: Record<string, string> = {}): string =>
    dictionary[key]!.replace(/\{(\w+)\}/g, (_, name: string) => vars[name]!);
  const layers = world.layers.map(
    (layer, index) =>
      `<li><strong>${escapeHtml(text(`interior.layer.${layer.name}`))}</strong>, ${escapeHtml(
        layerMeasure(
          world,
          index,
          text,
          (value) => ({ value, unit: 'km' }),
          (n, digits) => formatNumber(n, digits, locale)
        )
      )}</li>`
  );
  const about = [
    text(`interior.basis.${world.basis}`),
    ...(world.note ? [text(`interior.note.${world.note}`)] : []),
  ].join(' ');
  const links = world.sources.map(
    ({ publisher, title, url }) =>
      `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(`${publisher}, ${title}`)}</a>`
  );
  return (
    `<h2>${escapeHtml(text('interior.label'))}</h2><ol>${layers.join('')}</ol>` +
    `<p>${escapeHtml(about)} ${links.join(' ; ')}</p>`
  );
}

/** Les morceaux rapportés sur Terre, comme dans la fiche (lot 49) : mêmes quantités, mêmes phrases, mêmes sources. */
function samplesSection(body: string, locale: Locale): string {
  const samples = samplesOf(
    returnedSamples.samples as readonly ReturnedSample[],
    body
  );
  const fallen = (
    fallenIndex.worlds as unknown as Record<string, FallenPieces>
  )[body];
  if (samples.length === 0 && !fallen) return '';
  const dictionary = messages[locale] as Record<string, string>;
  const text = (key: string, vars: Record<string, string> = {}): string =>
    dictionary[key]!.replace(/\{(\w+)\}/g, (_, name: string) => vars[name]!);
  // Sans zéro ajouté : « 21,550 kg » annoncerait une pesée au gramme.
  const format = (n: number, digits: number): string =>
    formatNumber(
      n,
      [0, 1, 2].find((d) => d < digits && Number(n.toFixed(d)) === n) ?? digits,
      locale
    );
  const rows = samples.map(
    (sample) =>
      `<li><strong>${escapeHtml(sample.mission)}</strong>, ${escapeHtml(
        `${sampleAmount(sample, text, format)}. ${text('samples.back', {
          day: formatIsoDay(sample.returned, locale, locale),
        })} ${text(`samples.how.${sample.how}`)}`
      )}</li>`
  );
  const sources: Record<
    string,
    { publisher: string; title: string; url: string }
  > = { ...returnedSamples.sources, ...fallenIndex.sources };
  const links = [
    ...new Set([
      ...samples.flatMap((s) => s.sources),
      ...(fallen?.sources ?? []),
    ]),
  ].map((key) => {
    const { publisher, title, url } = sources[key]!;
    return `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(`${publisher}, ${title}`)}</a>`;
  });
  const totals = sampleTotals(samples, text, format);
  return (
    (samples.length > 0
      ? `<h2>${escapeHtml(text('samples.label'))}</h2>` +
        (totals ? `<p>${escapeHtml(totals)}</p>` : '') +
        `<ul>${rows.join('')}</ul>`
      : '') +
    sampleHomes(samples, text)
      .map((home) => `<p>${escapeHtml(home)}</p>`)
      .join('') +
    (fallen
      ? `<h2>${escapeHtml(text('samples.fallen.label'))}</h2><p>${escapeHtml(
          fallenText(body, fallen, text, format, (items) =>
            new Intl.ListFormat(INTL_LOCALE[locale]).format(items)
          )
        )}</p>`
      : '') +
    `<p>${links.join(' ; ')}</p>`
  );
}

/** Une phrase de page, dans une langue, avec son `{name}` rempli. */
function pageText(
  key: keyof typeof PAGE_TEXT,
  locale: Locale,
  name = '',
  article = ''
): string {
  return PAGE_TEXT[key][locale]
    .replace(/^\{name\}/, name.charAt(0).toUpperCase() + name.slice(1))
    .replace(/\{name\}/g, name)
    .replace(/\{article\}/g, article);
}

/**
 * Le chemin d'une page de corps dans une langue : `/jupiter/` en anglais, `/es/jupiter/` sinon.
 *
 * L'anglais reste a la racine parce que ses URL sont indexees depuis le 2026-09-10, et une URL
 * publiee ne se deplace pas. Meme regle que les pages documentaires (`documentPage.docPath`).
 */
export function bodyPagePath(name: string, locale: Locale): string {
  const segment = LOCALE_PATH[locale];
  const slug = name.toLowerCase();
  return segment === '' ? slug : `${segment}/${slug}`;
}

export function bodyLandingPages(
  config: CelestialConfig,
  origin: string,
  locale: Locale = 'en',
  /** Corps → missions qui le visent, chemin sans langue (`missions/voyager`). */
  missions: ReadonlyMap<
    string,
    readonly { name: string; slug: string }[]
  > = new Map(),
  /** Corps → fragment HTML de ses survols, mises en orbite, périhélies et contacts, dans cette langue. */
  events: ReadonlyMap<string, string> = new Map()
): BodyPage[] {
  const flat = flattenBodies(config);
  const parentOf = new Map<string, string>();
  for (const [name, cfg] of Object.entries(config.bodies))
    for (const satellite of Object.keys(cfg.satellites ?? {}))
      parentOf.set(satellite, name);

  const dict = messages[locale];
  const displayOf = (name: string): string => {
    const cfg = flat.get(name);
    return (
      cfg?.displayName?.[locale] ??
      cfg?.displayName?.en ??
      name.charAt(0).toUpperCase() + name.slice(1)
    );
  };

  const pages: BodyPage[] = [];
  for (const [name, cfg] of flat.entries()) {
    if (cfg.kind === 'skybox') continue;
    const slug = bodyPagePath(name, locale);
    const displayName = displayOf(name);
    const parent = parentOf.get(name);
    const article = articleOrbitOf(cfg);
    const photos = cfg.publishedOrbit?.photos !== undefined;
    const until = cfg.lifespan
      ? formatIsoDay(
          new Date(cfg.lifespan.toMs).toISOString().slice(0, 10),
          locale,
          locale
        )
      : undefined;
    const title = dict[bodyTitleKey(cfg)].replace('{name}', displayName);
    const spoken = nameInSentence(name, locale, displayName);
    const invitation = article
      ? pageText(
          photos ? 'photosCallToAction' : 'articleCallToAction',
          locale,
          spoken,
          article
        )
      : until
        ? pageText('callToActionUntil', locale, spoken, until)
        : pageText('callToAction', locale, spoken);
    const description =
      cfg.realData?.description?.[locale] ??
      cfg.realData?.description?.en ??
      '';
    const { facts, sources } = bodyFactsWithSources(
      cfg,
      parent ? displayOf(parent) : undefined,
      locale
    );
    pages.push({
      slug,
      displayName,
      // Titre COURT, sans nom de site. Mesuré sur les 51 pages générées : le format précédent
      // (« … — live position, size and orbit | Solar System 3D ») faisait 58 à 65 caractères et
      // 43 d'entre eux se faisaient tronquer dans les résultats de recherche. Le nom du corps
      // était déjà en tête, donc la coupe mangeait le nom du site plutôt que le sujet — mais
      // une ellipse en fin de titre reste du bruit. Google ajoute lui-même le nom du site quand
      // il le juge utile ; le budget est mieux dépensé sur ce qui distingue la page.
      body: name,
      locale,
      article,
      ...(until ? { until } : {}),
      ...(photos ? { photos } : {}),
      title,
      // La phrase d'appel est ajoutée APRÈS la troncature : sinon c'est elle qui se fait
      // couper en plein milieu dans les résultats de recherche, ce qui est exactement
      // l'endroit où elle doit être lisible.
      description: description
        ? `${trimForMeta(description, 92)} ${invitation}`
        : pageText('fallbackDescription', locale, spoken),
      heading: title,
      summary: description,
      facts,
      sources,
      // Même règle de chemin que les documents (`documentPage.docPath`), écrite ici sans
      // l'importer : `documentPage` importe déjà ce module.
      missions: (missions.get(name) ?? []).map((mission) => ({
        name: mission.name,
        href:
          LOCALE_PATH[locale] === ''
            ? `/${mission.slug}/`
            : `/${LOCALE_PATH[locale]}/${mission.slug}/`,
      })),
      events: events.get(name) ?? '',
      // Barre finale VOULUE. La page est `dist/<slug>/index.html` : Firebase sert un index de
      // répertoire et redirige `/jupiter` (301) vers `/jupiter/`. Un canonique sans barre
      // désignerait donc une URL qui redirige — le canonique doit nommer l'adresse finale.
      // Vérifié localement : `vite preview` sert la page sur `/jupiter/` et retombe sur le
      // shell SPA sur `/jupiter`, même distinction.
      canonical: `${origin}/${slug}/`,
      // La vignette est PARTAGÉE par les quatre langues : `socialCard.ts` peint la texture du
      // corps, sans un mot de texte, donc une page espagnole n'a aucune raison d'en avoir une
      // autre. C'est aussi ce qui garde les 57 vignettes à 57 (garde de l'invariant du lot).
      image: `${origin}/social/${name.toLowerCase()}.jpg`,
      // Décrit ce que l'image MONTRE, pas ce que la page raconte : c'est un texte alternatif,
      // lu à voix haute par un lecteur d'écran sur une carte de partage.
      imageAlt: pageText('imageAlt', locale, displayName),
      visual: bodyVisual(cfg, name),
    });
  }
  return pages.sort((a, b) => a.slug.localeCompare(b.slug));
}

/**
 * Remplace une portion délimitée, en ÉCHOUANT si le repère n'existe pas.
 *
 * Le mode d'échec à éviter est connu de ce dépôt : un `replace` dont le motif ne correspond
 * plus devient un no-op SILENCIEUX. Ici cela produirait cinquante pages portant toutes le
 * titre de l'accueil — du contenu dupliqué, exactement ce que ces pages existent pour éviter,
 * et rien pour le signaler. Une mise à jour de Vite ou du HTML doit casser le build, pas le
 * référencement.
 */
function replaceBetween(
  html: string,
  start: string,
  end: string,
  replacement: string
): string {
  const from = html.indexOf(start);
  if (from < 0) throw new Error(`repère introuvable dans le HTML : ${start}`);
  const to = html.indexOf(end, from + start.length);
  if (to < 0) throw new Error(`fin introuvable dans le HTML : ${end}`);
  return html.slice(0, from) + start + replacement + html.slice(to);
}

/** Remplace la valeur d'un attribut `content="…"` (ou `href`) du bloc qui suit `anchor`. */
function replaceAttrAfter(
  html: string,
  anchor: string,
  attribute: string,
  value: string
): string {
  const anchorAt = html.indexOf(anchor);
  if (anchorAt < 0) throw new Error(`repère introuvable : ${anchor}`);
  const attrAt = html.indexOf(`${attribute}="`, anchorAt);
  if (attrAt < 0)
    throw new Error(`attribut ${attribute} introuvable après ${anchor}`);
  const valueAt = attrAt + attribute.length + 2;
  const valueEnd = html.indexOf('"', valueAt);
  if (valueEnd < 0) throw new Error(`valeur non terminée pour ${attribute}`);
  return html.slice(0, valueAt) + escapeHtml(value) + html.slice(valueEnd);
}

/** Le contenu textuel indexable de la page, réutilisé par `<noscript>` et le bloc lecteur. */
function contentBlock(page: BodyPage): string {
  const facts = page.facts
    .map(
      (fact) =>
        `<dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}` +
        (fact.source === undefined
          ? ''
          : `<sup><a href="#source-${fact.source}">${fact.source}</a></sup>` +
            // `fact.method.derived` vaut DÉJÀ « derived value » / « valeur dérivée » : le
            // gabarit « {method} value » qui l'enveloppait rendait « (derived value value) »,
            // en anglais comme dans les trois autres langues. Trouvé en RELISANT la page
            // rendue, pas par un test : aucune garde ne comparait cette parenthèse. Il y en a
            // une maintenant (`localisedPages.test.ts`).
            (fact.method === 'measured'
              ? ''
              : ` (${messages[page.locale][`fact.method.${fact.method}` as 'fact.method.derived']})`)) +
        '</dd>'
    )
    .join('');
  // Chaque valeur renvoie à sa source primaire : c'est ce qui distingue ces pages d'une copie
  // d'encyclopédie, et ce qu'un enseignant vérifie en premier.
  const sources = page.sources.length
    ? `<h2>${escapeHtml(pageText('sources', page.locale))}</h2><ol>${page.sources
        .map(
          (source) =>
            `<li id="source-${source.index}" value="${source.index}">${escapeHtml(source.text)}. ` +
            `<a href="${escapeHtml(source.url)}" rel="noopener noreferrer">${escapeHtml(source.url)}</a></li>`
        )
        .join('')}</ol>`
    : '';
  const summary = page.summary ? `<p>${escapeHtml(page.summary)}</p>` : '';
  // Le même titre que le bloc de la fiche (`bi.missions.label`), et la même note : une cible
  // déclarée n'est pas un relevé d'observation, et le début est celui du projet.
  const missions = page.missions.length
    ? `<h2>${escapeHtml(messages[page.locale]['bi.missions.label'])}</h2><ul>${page.missions
        .map(
          (mission) =>
            `<li><a href="${escapeHtml(mission.href)}">${escapeHtml(mission.name)}</a></li>`
        )
        .join('')}</ul>`
    : '';
  const spoken = nameInSentence(page.body, page.locale, page.displayName);
  const interior = interiorSection(page.body, page.locale);
  const samples = samplesSection(page.body, page.locale);
  const placed = page.article
    ? pageText(
        page.photos ? 'placedByPhotos' : 'placedByArticle',
        page.locale,
        spoken,
        page.article
      )
    : page.until
      ? pageText('placedUntil', page.locale, spoken, page.until)
      : pageText('placed', page.locale, spoken);
  return (
    summary +
    `<p>${escapeHtml(placed)} ${escapeHtml(pageText('intro', page.locale, spoken))}</p>` +
    (facts ? `<dl>${facts}</dl>` : '') +
    interior +
    samples +
    missions +
    page.events +
    sources
  );
}

/**
 * Une page de corps à partir du `index.html` CONSTRUIT : mêmes scripts, mêmes styles, mêmes
 * chemins absolus (`/assets/…`), seules les balises de tête et le contenu textuel changent.
 * La page EST donc l'application, ouverte sur ce corps — pas une page intermédiaire qui
 * demanderait un clic de plus.
 */
export function renderBodyPage(
  baseHtml: string,
  page: BodyPage,
  origin = new URL(page.canonical).origin
): string {
  // Les quatre adresses de CE corps, dérivées de la même règle que son propre chemin.
  const alternates = Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      `${origin}/${bodyPagePath(page.body, locale)}/`,
    ])
  ) as Record<Locale, string>;
  // Données structurées PROPRES à la page. Sans cela, cinquante et une pages annonceraient la
  // même entité `WebApplication`, mots-clés compris — de la donnée structurée dupliquée, ce que
  // ces pages existent précisément pour éviter. Ici chaque page se décrit elle-même et se
  // rattache à l'application, ce qui est à la fois vrai et distinct.
  return renderLandingPage(
    baseHtml,
    page,
    contentBlock(page),
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url: page.canonical,
      inLanguage: page.locale,
      isPartOf: {
        '@type': 'WebApplication',
        name: 'Galaxy',
        url: `${origin}/`,
        applicationCategory: 'EducationalApplication',
      },
      about: { '@type': 'Thing', name: page.displayName },
    },
    page.locale,
    alternates
  );
}

/**
 * Réécrit les balises de tête, les données structurées et le contenu textuel d'`index.html`.
 * Partagé par les pages de corps et d'éclipse : les quatre contraintes de l'en-tête (fichier
 * statique, pas de script en ligne, contenu réel, repère absent = build cassé) valent pour les
 * deux, et une seule implémentation les tient.
 */
export function renderLandingPage(
  baseHtml: string,
  page: LandingPage,
  block: string,
  structuredData: object,
  /**
   * La langue de la page et ses variantes, quand elle en a.
   *
   * `alternates` porte l'URL ABSOLUE de chaque langue, `x-default` compris : un `hreflang` non
   * RÉCIPROQUE est ignoré par Google, donc chaque page doit nommer toutes ses sœurs, elle-même
   * incluse. Absent, rien n'est déclaré — c'était l'état des pages de corps avant le lot 20,
   * quand elles n'existaient qu'en anglais.
   */
  locale: Locale = 'en',
  alternates: Readonly<Partial<Record<Locale, string>>> = {}
): string {
  let html = baseHtml;
  html = replaceAttrAfter(html, '<html', 'lang', HTML_LANG[locale]);
  html = replaceBetween(html, '<title>', '</title>', escapeHtml(page.title));
  html = replaceAttrAfter(
    html,
    'name="description"',
    'content',
    page.description
  );
  html = replaceAttrAfter(html, 'rel="canonical"', 'href', page.canonical);
  const links = LOCALES.filter(
    (candidate) => alternates[candidate] !== undefined
  )
    .map(
      (candidate) =>
        `<link rel="alternate" hreflang="${candidate}" href="${escapeHtml(alternates[candidate]!)}" />`
    )
    .join('\n    ');
  if (links !== '') {
    // Les variantes de l'ACCUEIL sont héritées d'`index.html` et pointent toutes vers `/` : les
    // garder ferait déclarer à cette page huit variantes dont trois menant ailleurs, c'est-à-dire
    // un ensemble contradictoire qu'un moteur ignore purement. On les RETIRE avant d'écrire les
    // siennes. Même famille de piège que `og:image:width` documenté plus bas : une balise héritée
    // est une balise qu'on n'a pas écrite, donc qu'on oublie de regarder.
    html = html.replace(/\s*<link\s+rel="alternate"[\s\S]*?\/>/g, '');
    html = html.replace(
      `<link rel="canonical" href="${escapeHtml(page.canonical)}" />`,
      `<link rel="canonical" href="${escapeHtml(page.canonical)}" />\n    ${links}\n    <link rel="alternate" hreflang="x-default" href="${escapeHtml(alternates.en ?? page.canonical)}" />`
    );
  }
  html = replaceAttrAfter(html, 'property="og:title"', 'content', page.title);
  html = replaceAttrAfter(
    html,
    'property="og:description"',
    'content',
    page.description
  );
  html = replaceAttrAfter(html, 'property="og:url"', 'content', page.canonical);
  // L'ancre porte son guillemet fermant : sans lui `property="og:image` correspondrait aussi à
  // `og:image:width`, et selon l'ordre des balises la vignette finirait écrite dans la largeur.
  html = replaceAttrAfter(html, 'property="og:image"', 'content', page.image);
  html = replaceAttrAfter(
    html,
    'property="og:image:alt"',
    'content',
    page.imageAlt
  );
  // Réécrites depuis les constantes de `socialCard.ts` plutôt que laissées telles quelles : ces
  // deux nombres sont ce sur quoi un réseau social réserve sa place avant d'avoir téléchargé
  // l'image. Les laisser en dur, c'est accepter qu'un jour on change le format de la carte et
  // que cinquante et une pages annoncent des dimensions fausses sans que rien ne le dise.
  html = replaceAttrAfter(
    html,
    'property="og:image:width"',
    'content',
    String(CARD_WIDTH)
  );
  html = replaceAttrAfter(
    html,
    'property="og:image:height"',
    'content',
    String(CARD_HEIGHT)
  );
  html = replaceAttrAfter(html, 'name="twitter:image"', 'content', page.image);
  html = replaceAttrAfter(html, 'name="twitter:title"', 'content', page.title);
  html = replaceAttrAfter(
    html,
    'name="twitter:description"',
    'content',
    page.description
  );

  html = replaceBetween(
    html,
    '<script type="application/ld+json">',
    '</script>',
    JSON.stringify(structuredData)
  );

  html = replaceBetween(
    html,
    '<h1 class="sr-only">',
    '</h1>',
    escapeHtml(locale === 'fr' ? frenchSpacing(page.heading) : page.heading)
  );
  const text = locale === 'fr' ? frenchSpacingHtml(block) : block;
  html = replaceBetween(html, '<noscript>', '</noscript>', text);
  // Le même contenu, cette fois hors de `<noscript>` : une page rendue par un crawler moderne
  // (qui exécute donc le script) ne verrait sinon qu'un canevas WebGL et aucun mot à indexer.
  //
  // PAS de `aria-hidden` ici, et c'est délibéré. Masqué à l'œil ET aux lecteurs d'écran, ce
  // bloc n'aurait servi qu'aux robots — c'est la forme même du cloaking, et le risque de
  // sanction dépasse de loin le gain. Sans lui, il devient ce qu'il aurait toujours dû être :
  // l'alternative textuelle d'un canevas WebGL, c'est-à-dire la seule description de la scène
  // qu'un utilisateur de lecteur d'écran arrivant sur `/jupiter/` puisse entendre. Utile à
  // quelqu'un, donc légitime pour un moteur.
  html = html.replace(
    '</noscript>',
    `</noscript><section class="sr-only">${text}</section>`
  );
  return html;
}

/** Sitemap complet : accueil, confidentialité, puis un `url` par page (corps, éclipses). */
export function renderSitemap(
  pages: readonly Pick<LandingPage, 'canonical'>[],
  origin: string,
  lastmod: string
): string {
  const entry = (loc: string, priority: string, freq: string): string =>
    `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n` +
    `    <changefreq>${freq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  const urls = [
    entry(`${origin}/`, '1.0', 'monthly'),
    entry(`${origin}/privacy.html`, '0.3', 'yearly'),
    ...pages.map((page) => entry(page.canonical, '0.7', 'monthly')),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join('\n') +
    '\n</urlset>\n'
  );
}

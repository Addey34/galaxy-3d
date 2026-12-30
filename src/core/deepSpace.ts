/**
 * L'ESPACE PROFOND (GAL-UNIVERSE-EXPANSION-001) : placer dans l'espace les quelques objets du ciel
 * profond dont une distance est PUBLIÉE, et dire ce que ce placement vaut. Module PUR (ni DOM ni
 * Three.js).
 *
 * Le catalogue du ciel profond (`deepsky.json`, OpenNGC) ne porte que des directions, des magnitudes
 * et des tailles apparentes : aucune distance. Les distances de ce module viennent d'un registre à
 * part (`registry/deep-space/distances.json`), une valeur par objet, lue dans l'article qui la
 * publie, avec son incertitude, sa méthode et la NATURE de la mesure. Un objet sans entrée n'a pas de
 * distance et n'entre pas dans l'espace : il reste une direction.
 *
 * Quatre natures de distance, qu'on ne confond pas (`DistanceNature`) :
 *   - `geometric` : une géométrie directe (parallaxe, binaires à éclipses, orbite d'une étoile) ;
 *   - `standard-candle` : une chandelle étalon (ici les Céphéides), dont la luminosité est ELLE-MÊME
 *     calibrée par une distance géométrique ; ce n'est pas une mesure directe ;
 *   - `combined` : la moyenne de plusieurs méthodes (parallaxes, cinématique, sous-naines, comptages) ;
 *   - un décalage spectral ne figure nulle part : aucun objet de ce registre n'est assez loin pour que
 *     cela ait un sens, et ce module ne le convertit pas.
 *
 * Repère : le Soleil à l'origine, le repère GALACTIQUE (IAU 1958, `core/galactic`), 1 unité de scène =
 * 1 kiloparsec (`UNITS_PER_KPC`). Aucun facteur de la scène solaire, aucune compression : une distance
 * est une distance. Un seul repère métrique pour tous les niveaux, la caméra change de recul.
 */
import { EQUATORIAL_TO_GALACTIC } from './galactic';
import { moonsAcross } from './deepSkyScale';
import type { DeepSkyObject } from './deepsky';
import { LIGHT_YEARS_PER_PARSEC } from './exoplanets';
import { starSlug } from './stellarPermalink';

export type Vec3 = [number, number, number];

export const UNITS_PER_KPC = 1;
export const PC_PER_KPC = 1000;
export const PC_PER_MPC = 1_000_000;

export type DistanceNature = 'geometric' | 'standard-candle' | 'combined';
export const NATURES: readonly DistanceNature[] = [
  'geometric',
  'standard-candle',
  'combined',
];

export type DistanceMethod =
  | 'vlba-parallax'
  | 'gaia-mean-parallax'
  | 'multi-method-mean'
  | 'eclipsing-binaries'
  | 'cepheids'
  | 'stellar-orbit'
  | 'hst-parallax'
  | 'red-giant-tip'
  | 'blue-supergiants'
  | 'surface-brightness-fluctuations'
  | 'maser-disc';
export const METHODS: readonly DistanceMethod[] = [
  'vlba-parallax',
  'gaia-mean-parallax',
  'multi-method-mean',
  'eclipsing-binaries',
  'cepheids',
  'stellar-orbit',
  'hst-parallax',
  'red-giant-tip',
  'blue-supergiants',
  'surface-brightness-fluctuations',
  'maser-disc',
];

/** Ce à quoi la distance s'applique : l'objet entier, ses étoiles, ou le centre d'une galaxie profonde. */
export type DistanceOf =
  | 'young-stars'
  | 'members'
  | 'cluster'
  | 'galaxy'
  | 'galaxy-centre'
  | 'sgra'
  | 'central-star'
  | 'pulsar';
export const OF_VALUES: readonly DistanceOf[] = [
  'young-stars',
  'members',
  'cluster',
  'galaxy',
  'galaxy-centre',
  'sgra',
  'central-star',
  'pulsar',
];

export interface Reference {
  authors: string;
  year: number;
  doi: string;
  arxiv: string;
  where: string;
}

interface DistanceFields {
  pc: number;
  /** Le module de distance, quand c'est lui que l'article publie : `pc` en est le calcul. */
  modulus?: number;
  errModulus?: number;
  errPlusPc?: number;
  errMinusPc?: number;
  errStatPc?: number;
  errSystPc?: number;
  /** `unspecified` : la source donne un ± sans dire s'il s'agit d'une erreur ou d'une dispersion. */
  errMeaning?: 'unspecified';
  lineOfSightDepthPc?: number;
  nature: DistanceNature;
  method: DistanceMethod;
  of: DistanceOf;
  /** La clé de `references`. */
  ref: string;
}

export interface ObjectDistance extends DistanceFields {
  /** La désignation OpenNGC du fichier du ciel profond (« NGC 5139 »). */
  designation: string;
}

export interface DeepSpaceData {
  readOn: string;
  references: Readonly<Record<string, Reference>>;
  galacticCentre: DistanceFields;
  objects: readonly ObjectDistance[];
}

const isPositive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Lit et VALIDE le registre : une entrée mal formée est une erreur au chargement, pas une valeur
 * absurde à l'écran. Chaque distance cite une référence qui existe, une nature et une méthode connues,
 * et porte une incertitude (asymétrique, ou statistique et systématique).
 */
export function parseDeepSpaceData(raw: unknown): DeepSpaceData {
  const data = raw as Partial<DeepSpaceData> | null;
  if (!data || typeof data !== 'object') throw new Error('registre illisible');
  if (
    typeof data.readOn !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.readOn)
  )
    throw new Error('date de lecture absente ou mal formée');
  const references = data.references;
  if (!references || typeof references !== 'object')
    throw new Error('références absentes');
  for (const [key, ref] of Object.entries(references)) {
    if (
      !ref ||
      typeof ref.authors !== 'string' ||
      !isPositive(ref.year) ||
      !/^10\.\d{4,9}\/\S+$/.test(ref.doi) ||
      !/^(\d{4}\.\d{4,5}|astro-ph\/\d{7})$/.test(ref.arxiv) ||
      typeof ref.where !== 'string'
    )
      throw new Error(`référence mal formée : ${key}`);
  }
  const check = (entry: DistanceFields, label: string): void => {
    if (!isPositive(entry.pc)) throw new Error(`${label} : distance invalide`);
    if (!NATURES.includes(entry.nature))
      throw new Error(`${label} : nature inconnue`);
    if (!METHODS.includes(entry.method))
      throw new Error(`${label} : méthode inconnue`);
    if (!OF_VALUES.includes(entry.of))
      throw new Error(`${label} : objet de la mesure inconnu`);
    if (!references[entry.ref]) throw new Error(`${label} : référence absente`);
    const asymmetric =
      isPositive(entry.errPlusPc) && isPositive(entry.errMinusPc);
    const split = isPositive(entry.errStatPc);
    if (!asymmetric && !split) throw new Error(`${label} : sans incertitude`);
    for (const key of [
      'errPlusPc',
      'errMinusPc',
      'errStatPc',
      'errSystPc',
      'lineOfSightDepthPc',
    ] as const) {
      const v = entry[key];
      if (v !== undefined && !isPositive(v))
        throw new Error(`${label} : ${key} invalide`);
    }
  };
  if (!data.galacticCentre) throw new Error('centre galactique absent');
  check(data.galacticCentre, 'centre galactique');
  const seen = new Set<string>();
  for (const object of data.objects ?? []) {
    if (typeof object.designation !== 'string' || seen.has(object.designation))
      throw new Error(
        `désignation absente ou en double : ${object.designation}`
      );
    seen.add(object.designation);
    check(object, object.designation);
  }
  if (!data.objects || data.objects.length === 0)
    throw new Error('aucun objet');
  return data as DeepSpaceData;
}

/** L'incertitude à tracer (parsecs) : asymétrique si publiée, sinon statistique et systématique en quadrature. */
export function distanceUncertainty(d: DistanceFields): {
  plusPc: number;
  minusPc: number;
} {
  if (isPositive(d.errPlusPc) && isPositive(d.errMinusPc))
    return { plusPc: d.errPlusPc, minusPc: d.errMinusPc };
  const stat = d.errStatPc ?? 0;
  const syst = d.errSystPc ?? 0;
  const total = Math.hypot(stat, syst);
  return { plusPc: total, minusPc: total };
}

// ---------------------------------------------------------------------------------------------
// Repères et conversions

/** Direction équatoriale J2000 → coordonnées galactiques (l, b) en degrés, l dans [0, 360[. */
export function galacticCoordinates(
  raDeg: number,
  decDeg: number
): { l: number; b: number } {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  const v: Vec3 = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const m = EQUATORIAL_TO_GALACTIC;
  const x = m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2];
  const y = m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2];
  const z = m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2];
  const l = (Math.atan2(y, x) * 180) / Math.PI;
  return {
    l: l < 0 ? l + 360 : l,
    b: (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI,
  };
}

/**
 * Position galactique cartésienne (parsecs) d'un point de direction équatoriale J2000 et de distance
 * `pc` : x vers le centre galactique, y dans le sens de la rotation, z vers le pôle galactique nord.
 */
export function galacticPositionPc(
  raDeg: number,
  decDeg: number,
  pc: number
): Vec3 {
  const { l, b } = galacticCoordinates(raDeg, decDeg);
  const lr = (l * Math.PI) / 180;
  const br = (b * Math.PI) / 180;
  return [
    pc * Math.cos(br) * Math.cos(lr),
    pc * Math.cos(br) * Math.sin(lr),
    pc * Math.sin(br),
  ];
}

/** Repère de la scène (Three.js : Y vers le haut) en kiloparsecs : X = x, Y = z, Z = −y (comme `core/stellarSpace`). */
export function sceneKpc(galacticPc: Readonly<Vec3>): Vec3 {
  const k = UNITS_PER_KPC / PC_PER_KPC;
  return [galacticPc[0] * k, galacticPc[2] * k, -galacticPc[1] * k];
}

/** Le centre galactique est sur l'axe +X du repère galactique : sa position à `pc` parsecs, dans la scène. */
export function galacticCentreScene(pc: number): Vec3 {
  return sceneKpc([pc, 0, 0]);
}

/**
 * L'étendue linéaire (parsecs) que sous-tend le grand axe APPARENT du catalogue à la distance `pc` :
 * 2 d tan(θ / 2). C'est une CONVERSION d'angle en longueur, pas la taille physique du système : le
 * catalogue dit à quelle profondeur l'axe est mesuré (isophote ou contour), et une galaxie s'étend
 * au-delà.
 */
export function physicalExtentPc(
  majorAxisArcmin: number | null,
  pc: number
): number | null {
  if (majorAxisArcmin === null || !(majorAxisArcmin > 0) || !(pc > 0))
    return null;
  const theta = (majorAxisArcmin / 60) * (Math.PI / 180);
  return 2 * pc * Math.tan(theta / 2);
}

/** Le diamètre apparent (minutes d'arc) d'une longueur `extentPc` vue à `pc` : l'inverse de `physicalExtentPc`. */
export function apparentArcmin(extentPc: number, pc: number): number {
  return (2 * Math.atan(extentPc / (2 * pc)) * 180 * 60) / Math.PI;
}

export type DistanceUnit = 'pc' | 'kpc' | 'Mpc';

/** L'unité lisible d'une distance : le parsec sous 1 kpc, le kiloparsec sous 1 Mpc, le mégaparsec au-delà. */
export function readableDistance(pc: number): {
  value: number;
  unit: DistanceUnit;
} {
  if (pc < PC_PER_KPC) return { value: pc, unit: 'pc' };
  if (pc < PC_PER_MPC) return { value: pc / PC_PER_KPC, unit: 'kpc' };
  return { value: pc / PC_PER_MPC, unit: 'Mpc' };
}

export const lightYears = (pc: number): number => pc * LIGHT_YEARS_PER_PARSEC;

// ---------------------------------------------------------------------------------------------
// Les niveaux d'échelle : un repère, quatre cadrages

export type LevelId = 'near' | 'galaxy' | 'group' | 'virgo';

export interface Level {
  id: LevelId;
  /** Le rayon que le niveau montre autour du Soleil, en parsecs. */
  radiusPc: number;
  /** Les cercles d'échelle (parsecs), dans le plan galactique : des repères d'instrument. */
  ringsPc: readonly number[];
  /** Le recul de la caméra, en rayons du niveau, quand le cadrage commun coupe ce qu'il montre. */
  reach?: number;
}

const ringsEvery = (step: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => step * (i + 1));

export const LEVELS: readonly Level[] = [
  { id: 'near', radiusPc: 500, ringsPc: ringsEvery(100, 5) },
  { id: 'galaxy', radiusPc: 15_000, ringsPc: ringsEvery(3_000, 5) },
  { id: 'group', radiusPc: 1_000_000, ringsPc: ringsEvery(200_000, 5) },
  {
    id: 'virgo',
    radiusPc: 20_000_000,
    ringsPc: ringsEvery(4_000_000, 5),
    reach: 3.4,
  },
];

export const levelById = (id: LevelId): Level =>
  LEVELS.find((l) => l.id === id) ?? LEVELS[0]!;

/** Un objet plus proche que ce rayon / `CROWDED` est confondu avec le Soleil : il se voit au niveau d'en dessous. */
const CROWDED = 20;
/** Un objet un peu au-delà du dernier cercle reste visible : on ne coupe pas à la graduation. */
const MARGIN = 1.15;

/** Vrai quand l'objet à `pc` est montré au niveau : ni confondu avec le Soleil, ni hors du dernier cercle. */
export function visibleAtLevel(level: Level, pc: number): boolean {
  return pc >= level.radiusPc / CROWDED && pc <= level.radiusPc * MARGIN;
}

/** Le niveau qui montre la distance `pc`, ou le plus lointain si aucune ne la contient. */
export function levelFor(pc: number): Level {
  return (
    LEVELS.find((l) => visibleAtLevel(l, pc)) ?? LEVELS[LEVELS.length - 1]!
  );
}

/** Le recul de la caméra (kiloparsecs) qui cadre un niveau : le Soleil au centre, le dernier cercle dans le champ. */
export function levelCameraKpc(level: Level): number {
  return (level.radiusPc * (level.reach ?? 2.6)) / PC_PER_KPC;
}

/**
 * La hauteur (kiloparsecs) au-dessus du plan galactique que vise la caméra à ce recul. Zéro jusqu'au Groupe local ;
 * au-delà elle monte : l'amas de la Vierge est presque au pôle nord galactique, et une vue centrée sur le Soleil
 * le laissait hors de l'écran. Elle ne dépend que du recul, donc un changement d'échelle reste continu.
 */
export function levelFocusHeightKpc(distanceKpc: number): number {
  const group = levelCameraKpc(levelById('group'));
  const virgo = levelCameraKpc(levelById('virgo'));
  const share = (distanceKpc - group) / (virgo - group);
  return VIRGO_FOCUS_KPC * Math.max(0, Math.min(1, share));
}
const VIRGO_FOCUS_KPC = 11_000;

/**
 * Le recul à l'instant `p` (0 à 1) d'un changement de niveau : géométrique (même rapport à chaque
 * instant, ce qui rend lisibles plusieurs ordres de grandeur), extrémités exactes.
 */
export function levelTransitionKpc(
  from: number,
  to: number,
  p: number
): number {
  const q = Math.max(0, Math.min(1, p));
  if (q === 0) return from;
  if (q === 1) return to;
  const eased = q * q * (3 - 2 * q);
  return from * Math.pow(to / from, eased);
}

// ---------------------------------------------------------------------------------------------
// Un objet du ciel profond placé dans l'espace

export interface PlacedObject {
  designation: string;
  slug: string;
  sky: DeepSkyObject;
  distance: ObjectDistance;
  /** Position galactique (parsecs). */
  galacticPc: Vec3;
  /** Position dans la scène (kiloparsecs). */
  scene: Vec3;
  /** l, b galactiques (degrés). */
  l: number;
  b: number;
  /** Étendue linéaire que sous-tend le grand axe du catalogue (parsecs), ou null. */
  extentPc: number | null;
  /** Combien de diamètres lunaires moyens mesure le grand axe (apparent), ou null. */
  moons: number | null;
  level: LevelId;
}

/** Le même identifiant que celui d'une adresse : la désignation normalisée (« ngc-5139 »). */
export const objectSlug = (designation: string): string =>
  starSlug(designation);

/**
 * Joint le registre des distances au catalogue du ciel profond, par désignation. Une désignation du
 * registre absente du catalogue est ignorée et rendue dans `missing` (un test l'interdit : le registre
 * ne peut pas décrire un objet que le ciel ne montre pas). L'ordre est celui de la distance croissante.
 */
export function placeObjects(
  data: DeepSpaceData,
  sky: readonly DeepSkyObject[]
): { placed: PlacedObject[]; missing: string[] } {
  const byDesignation = new Map(sky.map((o) => [o[0], o] as const));
  const placed: PlacedObject[] = [];
  const missing: string[] = [];
  for (const distance of data.objects) {
    const row = byDesignation.get(distance.designation);
    if (!row) {
      missing.push(distance.designation);
      continue;
    }
    const galacticPc = galacticPositionPc(row[5], row[6], distance.pc);
    const { l, b } = galacticCoordinates(row[5], row[6]);
    placed.push({
      designation: distance.designation,
      slug: objectSlug(distance.designation),
      sky: row,
      distance,
      galacticPc,
      scene: sceneKpc(galacticPc),
      l,
      b,
      extentPc: physicalExtentPc(row[8], distance.pc),
      moons: moonsAcross(row[8]),
      level: levelFor(distance.pc).id,
    });
  }
  placed.sort((a, b) => a.distance.pc - b.distance.pc);
  return { placed, missing };
}

/** L'objet demandé par une adresse (`ngc-5139`) ou par un numéro de Messier (`m-13`, `m13`), ou null. */
export function resolveObject(
  placed: readonly PlacedObject[],
  wanted: string
): PlacedObject | null {
  // « NGC 5139 » (la désignation du catalogue) comme « ngc-5139 » (l'adresse).
  const slug = wanted.trim().toLowerCase().replace(/\s+/g, '-');
  const direct = placed.find((p) => p.slug === slug);
  if (direct) return direct;
  const messier = /^m-?(\d{1,3})$/.exec(slug);
  if (!messier) return null;
  return placed.find((p) => p.sky[1] === Number(messier[1])) ?? null;
}

/**
 * Le rapport entre la distance de deux objets et le rapport inverse de leurs tailles apparentes : sert
 * au parcours guidé (deux objets de même taille apparente peuvent être à des distances très
 * différentes, donc avoir des tailles physiques très différentes).
 */
export function sizeRatio(a: PlacedObject, b: PlacedObject): number | null {
  if (a.extentPc === null || b.extentPc === null) return null;
  return a.extentPc / b.extentPc;
}

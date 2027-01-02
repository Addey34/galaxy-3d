/** LA FOULE AUTOUR DE LA TERRE (lot 85) : tout objet suivi depuis Spoutnik, mois par mois. Données : `scripts/generate-orbit-crowd.mjs`. */

export interface OrbitCrowdFile {
  readonly retrieved: string;
  readonly source: string;
  readonly pages: { readonly breakups: string; readonly small: string };
  readonly firstYear: number;
  /** Le nombre de mois comptés, depuis janvier de `firstYear`. */
  readonly months: number;
  readonly objects: number;
  /** Combien de satellites, d'étages et de pièces, de débris, à la fin de chaque mois. */
  readonly counts: readonly (readonly number[])[];
  /** Parmi les satellites du dernier mois, ceux du réseau Starlink. */
  readonly starlink: number;
  /** Ce qui tourne dans l'anneau géostationnaire. */
  readonly ring: number;
}

/** Les trois sortes, dans l'ordre du fichier. */
export const CROWD_KINDS = ['satellite', 'part', 'debris'] as const;
/** Un objet : mois d'arrivée, mois de départ, périgée, apogée (dizaines de km), inclinaison (centièmes de degré), sorte et groupe. */
export const CROWD_STRIDE = 6;

export const CROWD_VIEWS = [
  'today',
  'sputnik',
  'ring',
  'fengyun',
  'collision',
  'cosmos',
  'starlink',
] as const;
export type CrowdView = (typeof CROWD_VIEWS)[number];

export interface CrowdScene {
  readonly id: CrowdView;
  /** Le mois montré ; `null` : le dernier. */
  readonly month: readonly [year: number, month: number] | null;
  /** Le groupe mis en avant ; 0 : tous. */
  readonly group: number;
  /** D'où on le regarde : latitude, et ce que la vue embrasse de chaque côté, en rayons de la Terre. */
  readonly lat: number;
  readonly reach: number;
}
export const CROWD_SCENES: readonly CrowdScene[] = [
  { id: 'today', month: null, group: 0, lat: 18, reach: 1.5 },
  { id: 'sputnik', month: [1957, 10], group: 0, lat: 18, reach: 1.5 },
  { id: 'ring', month: null, group: 0, lat: 28, reach: 7.2 },
  { id: 'fengyun', month: [2007, 1], group: 1, lat: 18, reach: 1.5 },
  { id: 'collision', month: [2009, 2], group: 2, lat: 18, reach: 1.5 },
  { id: 'cosmos', month: [2021, 11], group: 3, lat: 18, reach: 1.5 },
  { id: 'starlink', month: null, group: 4, lat: 18, reach: 1.5 },
];
export const crowdScene = (id: string): CrowdScene | undefined =>
  CROWD_SCENES.find((scene) => scene.id === id);

/** Le mois de Spoutnik : octobre 1957. */
export const FIRST_OBJECT = 9;

/** Le rang d'un mois dans le fichier. */
export const monthIndex = (
  { firstYear }: Pick<OrbitCrowdFile, 'firstYear'>,
  [year, month]: readonly [number, number]
): number => (year - firstYear) * 12 + month - 1;
export const sceneMonth = (file: OrbitCrowdFile, scene: CrowdScene): number =>
  scene.month ? monthIndex(file, scene.month) : file.months - 1;
export const yearOf = (
  { firstYear }: Pick<OrbitCrowdFile, 'firstYear'>,
  month: number
): number => firstYear + Math.floor(month / 12);

/** Ce qui tourne à la fin d'un mois, sorte par sorte. */
export const crowdAt = (
  { counts }: OrbitCrowdFile,
  month: number
): readonly number[] => counts.map((list) => list[month] ?? 0);

/**
 * De combien le plan d'une orbite tourne autour de l'axe de la Terre, en radians par mois : le renflement de l'équateur le tire (J2). Des
 * morceaux partis ensemble tournent chacun à leur vitesse, selon leur hauteur et leur inclinaison : l'anneau du départ devient un voile en
 * quelques années. `half` : demi-grand axe, en rayons de la Terre.
 */
export function planeDrift(
  half: number,
  flattening: number,
  tiltRad: number
): number {
  const perDay =
    (-9.9641 * Math.cos(tiltRad)) /
    (half ** 3.5 * (1 - flattening * flattening) ** 2);
  return ((perDay * 30.4375) / 180) * Math.PI;
}

/** Combien d'un groupe restent en orbite à la fin d'un mois. */
export function groupAt(
  objects: Uint16Array,
  group: number,
  month: number
): number {
  let found = 0;
  for (let i = 0; i < objects.length; i += CROWD_STRIDE)
    if (
      objects[i + 5]! >> 2 === group &&
      objects[i]! <= month &&
      objects[i + 1]! > month
    )
      found++;
  return found;
}

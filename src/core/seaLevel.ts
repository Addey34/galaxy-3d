/** LE NIVEAU DE LA MER (lot 70) : les lieux à voir, l'histoire des 800 000 dernières années et ce qu'on dessine à chaque niveau. */

export interface SeaLevelFile {
  readonly retrieved: string;
  readonly rows: number;
  readonly columns: number;
  /** Le code de la carte qui vaut zéro mètre. */
  readonly offset: number;
  readonly iceAge: { readonly metres: number; readonly years: number };
  readonly allMelted: number;
  readonly since1880Cm: readonly [number, number];
  readonly firstM: number;
  readonly stepM: number;
  /** Terres gagnées (ou perdues) à chaque niveau, en millions de km². */
  readonly land: readonly number[];
  readonly iceAgeIce: number;
  readonly spreadM: number;
  /** Un niveau tous les mille ans, d'aujourd'hui vers le passé. */
  readonly history: readonly number[];
  readonly pages: Readonly<Record<string, string>>;
  readonly sources: {
    readonly relief: string;
    readonly history: string;
    readonly ice: string;
  };
}

export const SEA_PLACE_IDS = [
  'channel',
  'bering',
  'sahul',
  'sunda',
  'provence',
  'florida',
  'lowlands',
  'bengal',
  'antarctica',
] as const;
export type SeaPlaceId = (typeof SEA_PLACE_IDS)[number];

export interface SeaPlace {
  readonly id: SeaPlaceId;
  readonly lat: number;
  readonly lon: number;
  readonly frameKm: number;
  /** La mer qu'on y montre : celle de l'âge glaciaire, ou celle d'un monde sans glace. */
  readonly sea: 'low' | 'high';
}
export const SEA_PLACES: readonly SeaPlace[] = [
  { id: 'channel', lat: 51.5, lon: 0, frameKm: 1050, sea: 'low' },
  { id: 'bering', lat: 64, lon: -171, frameKm: 1900, sea: 'low' },
  { id: 'sahul', lat: -14, lon: 138, frameKm: 3000, sea: 'low' },
  { id: 'sunda', lat: 1, lon: 108, frameKm: 2600, sea: 'low' },
  { id: 'provence', lat: 43, lon: 5, frameKm: 700, sea: 'low' },
  { id: 'florida', lat: 29, lon: -84, frameKm: 1300, sea: 'high' },
  { id: 'lowlands', lat: 53, lon: 7, frameKm: 1100, sea: 'high' },
  { id: 'bengal', lat: 24, lon: 88.5, frameKm: 1200, sea: 'high' },
  { id: 'antarctica', lat: -78, lon: 0, frameKm: 4600, sea: 'high' },
];
export const seaPlace = (id: string): SeaPlace | undefined =>
  SEA_PLACES.find((place) => place.id === id);

/** Les bornes du curseur, en mètres ; la plus basse est celle de l'histoire, la plus haute celle d'un monde sans glace. */
export const SEA_MIN_M = -130;
export const SEA_MAX_M = 70;

/** Le contour des glaces n'est connu ici qu'autour du dernier maximum glaciaire. */
const ICE_AGE_KYR = [19, 26] as const;
const ICE_AGE_FROM_M = -115;

export interface SeaState {
  readonly metres: number;
  /** En milliers d'années, quand le niveau vient de l'histoire ; `null` quand il est choisi à la main. */
  readonly kyr: number | null;
}

/** Les grandes glaces d'il y a 20 000 ans se dessinent à cette époque-là, ou quand on baisse la mer à son niveau. */
export const iceAgeShown = ({ metres, kyr }: SeaState): boolean =>
  kyr === null
    ? metres <= ICE_AGE_FROM_M
    : kyr >= ICE_AGE_KYR[0] && kyr <= ICE_AGE_KYR[1];

/** Le Groenland et l'Antarctique ne perdent leur glace qu'au dernier cran. */
export const allMelted = ({ metres }: SeaState): boolean => metres >= SEA_MAX_M;

export const oldestKyr = ({ history }: SeaLevelFile): number =>
  history.length - 1;

/** Le niveau d'une époque, entre deux relevés compris. */
export function seaAt(file: SeaLevelFile, kyr: number): number {
  const at = Math.max(0, Math.min(oldestKyr(file), kyr));
  const i = Math.min(Math.floor(at), oldestKyr(file) - 1);
  const [a, b] = [file.history[i]!, file.history[i + 1]!];
  return a + (b - a) * (at - i);
}

/** Ce que la terre gagne (ou perd, en négatif) à ce niveau, en millions de km². */
export function landChange(file: SeaLevelFile, metres: number): number {
  const at = (metres - file.firstM) / file.stepM;
  const i = Math.max(0, Math.min(file.land.length - 2, Math.floor(at)));
  const [a, b] = [file.land[i]!, file.land[i + 1]!];
  return a + (b - a) * Math.max(0, Math.min(1, at - i));
}

/** La courbe de l'histoire dans une boîte, du plus vieux à gauche à aujourd'hui à droite. */
export function historyPath(
  file: SeaLevelFile,
  width: number,
  height: number
): string {
  const old = oldestKyr(file);
  const top = Math.max(...file.history);
  const span = top - Math.min(...file.history);
  return file.history
    .map((metres, kyr) => {
      const x = (1 - kyr / old) * width;
      const y = ((top - metres) / span) * height;
      return `${kyr ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');
}
/** La hauteur d'un niveau dans la même boîte. */
export function historyY(
  file: SeaLevelFile,
  metres: number,
  height: number
): number {
  const top = Math.max(...file.history);
  return ((top - metres) / (top - Math.min(...file.history))) * height;
}

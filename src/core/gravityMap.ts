/**
 * PLUS LOURD ICI, PLUS LÉGER LÀ (lot 78) : de combien l'attraction de chaque endroit de la Lune et de Mars s'écarte de celle du monde entier,
 * à la même altitude (`pnpm gravity:generate`), dite par une balance sous une personne de 70 kg.
 */
export const GRAVITY_WORLDS = ['moon', 'mars'] as const;
export type GravityWorld = (typeof GRAVITY_WORLDS)[number];
export const GRAVITY_PLACES = [
  'serenity',
  'crises',
  'orientale',
  'olympus',
  'valles',
  'isidis',
] as const;
export type GravityPlaceId = (typeof GRAVITY_PLACES)[number];

/** La personne sur la balance, en kg. */
export const PERSON_KG = 70;

export interface GravityPlace {
  id: GravityPlaceId;
  lat: number;
  lon: number;
  page: string;
}
export interface GravityWorldFile {
  source: string;
  /** La première et la dernière année des mesures. */
  first: number;
  last: number;
  columns: number;
  rows: number;
  count: number;
  mean: number;
  /** L'écart que vaut l'octet extrême, en milligals. */
  reach: number;
  /** L'attraction moyenne de ce monde, en milligals. */
  averageMgal: number;
  places: readonly GravityPlace[];
}
export interface GravityFile {
  retrieved: string;
  worlds: Record<GravityWorld, GravityWorldFile>;
}
export interface GravityMap {
  world: GravityWorld;
  file: GravityWorldFile;
  retrieved: string;
  /** Du sud au nord et de 180° ouest à 180° est. */
  bytes: Uint8Array;
}

/** Les couleurs, en grammes de plus ou de moins sur la balance : du bleu au rouge par un gris clair. */
export const GRAVITY_INKS: Record<
  GravityWorld,
  readonly (readonly [number, string])[]
> = {
  moon: [
    [-150, '#14337d'],
    [-75, '#2f6fc0'],
    [-25, '#a9cbe8'],
    [0, '#ecebe7'],
    [25, '#f6c9a8'],
    [75, '#e0603a'],
    [150, '#8e0d28'],
  ],
  mars: [
    [-150, '#14337d'],
    [-60, '#2f6fc0'],
    [-15, '#a9cbe8'],
    [0, '#ecebe7'],
    [15, '#f6c9a8'],
    [60, '#e0603a'],
    [150, '#a3152c'],
    [500, '#3d0219'],
  ],
};

/** Ce que vaut un octet, en grammes sur la balance. */
export const gramsOf = (
  { reach, averageMgal }: GravityWorldFile,
  byte: number
): number =>
  (Math.sign(byte - 128) *
    ((byte - 128) / 127) ** 2 *
    reach *
    PERSON_KG *
    1e3) /
  averageMgal;

/** De combien la balance s'écarte de 70 kg à cet endroit, en grammes. */
export function gramsAt(
  { file, bytes }: GravityMap,
  lat: number,
  lon: number
): number {
  const { rows, columns } = file;
  const row = Math.max(
    0,
    Math.min(rows - 1, Math.floor(((lat + 90) / 180) * rows))
  );
  const column =
    ((Math.floor(((lon + 180) / 360) * columns) % columns) + columns) % columns;
  return gramsOf(file, bytes[row * columns + column]!);
}

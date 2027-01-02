/** LES OCÉANS VIDÉS (lot 82) : la profondeur d'un endroit, et ce qui reste d'eau à chaque niveau. Données : `scripts/generate-ocean-floor.mjs`. */

export interface OceanFloorFile {
  readonly retrieved: string;
  readonly rows: number;
  readonly columns: number;
  /** La profondeur du code 255, en mètres. */
  readonly scaleM: number;
  readonly stepM: number;
  /** La moyenne de la carte des profondeurs, et celle de l'ombre. */
  readonly means: readonly [number, number];
  /** L'ombre d'un sol plat. */
  readonly flat: number;
  /** Le point le plus profond, mesuré par la NOAA : plus bas que ce qu'une case de 9 km en garde. */
  readonly deepestM: number;
  /** La part du fond à sec, et celle de l'eau qui reste, en centièmes, tous les `stepM` mètres. */
  readonly dry: readonly number[];
  readonly left: readonly number[];
  readonly pages: Readonly<Record<string, string>>;
  readonly relief: string;
}

export const OCEAN_VIEWS = [
  'world',
  'atlantic',
  'mediterranean',
  'zealandia',
  'hawaii',
  'mariana',
] as const;
export type OceanView = (typeof OCEAN_VIEWS)[number];

export interface OceanPlace {
  readonly id: OceanView;
  readonly lat: number;
  readonly lon: number;
  readonly frameKm: number;
  /** De combien de mètres la mer y est baissée. */
  readonly metres: number;
  /** Ce qu'on y nomme, et où. */
  readonly named?: readonly [lat: number, lon: number];
}
export const OCEAN_PLACES: readonly OceanPlace[] = [
  { id: 'world', lat: 25, lon: -28, frameKm: 3600, metres: 200 },
  {
    id: 'atlantic',
    lat: 22,
    lon: -38,
    frameKm: 3000,
    metres: 3500,
    named: [33, -39.5],
  },
  { id: 'mediterranean', lat: 37, lon: 15, frameKm: 1500, metres: 3000 },
  {
    id: 'zealandia',
    lat: -41,
    lon: 172,
    frameKm: 1900,
    metres: 2500,
    named: [-50, 173],
  },
  {
    id: 'hawaii',
    lat: 20,
    lon: -156.5,
    frameKm: 560,
    metres: 5500,
    named: [19.82, -155.47],
  },
  {
    id: 'mariana',
    lat: 14.5,
    lon: 144.5,
    frameKm: 1100,
    metres: 7000,
    named: [11.37, 142.59],
  },
];
export const oceanPlace = (id: string): OceanPlace | undefined =>
  OCEAN_PLACES.find((place) => place.id === id);

/** Une tour Eiffel, antenne comprise, en mètres. */
const TOWER_M = 330;
export const towers = (metres: number): number => Math.round(metres / TOWER_M);

/** Le code de la carte pour un niveau : une profondeur d'un code plus petit est à sec. */
export const levelCode = (
  { scaleM }: OceanFloorFile,
  metres: number
): number =>
  metres <= 0 ? 0 : 1 + 254 * Math.sqrt(Math.min(1, metres / scaleM));

/** La profondeur d'un endroit, en mètres ; `null` à terre. */
export function depthAt(
  { rows, columns, scaleM }: OceanFloorFile,
  codes: Uint8Array,
  lat: number,
  lon: number
): number | null {
  const y = Math.min(rows - 1, Math.round(((90 - lat) * rows) / 180));
  const x = Math.round((((lon + 540) % 360) * columns) / 360) % columns;
  const code = codes[y * columns + x]!;
  return code ? ((code - 1) / 254) ** 2 * scaleM : null;
}

/** Une part relevée tous les `stepM` mètres, lue entre deux relevés. */
export function shareAt(
  { stepM }: OceanFloorFile,
  shares: readonly number[],
  metres: number
): number {
  const at = Math.max(0, Math.min(shares.length - 1, metres / stepM));
  const i = Math.min(shares.length - 2, Math.floor(at));
  return shares[i]! + (shares[i + 1]! - shares[i]!) * (at - i);
}

/** Le niveau en route d'un palier à l'autre : lent sur les hauts-fonds, où tout se joue, rapide dans les grands fonds. */
export function between(from: number, to: number, share: number): number {
  const root =
    Math.sqrt(from) + (Math.sqrt(to) - Math.sqrt(from)) * Math.min(1, share);
  return root * root;
}

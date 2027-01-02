/** LES LUMIÈRES DE LA NUIT DEPUIS 1992 (lot 84) : onze périodes, et la lumière de chaque pays. Données : `scripts/generate-night-lights.mjs`. */

export interface NightLightsFile {
  readonly retrieved: string;
  readonly source: string;
  readonly paper: string;
  readonly pages: Readonly<Record<string, string>>;
  /** La première et la dernière année de chaque période. */
  readonly periods: readonly (readonly [first: number, last: number])[];
  /** Les bords de la carte, en degrés de latitude. */
  readonly north: number;
  readonly south: number;
  readonly lands: {
    readonly columns: number;
    readonly rows: number;
    readonly count: number;
    readonly mean: number;
  };
  /** La lumière du monde par période, puis celle de chaque pays : en millionièmes de celle du monde à la première période. */
  readonly world: readonly number[];
  readonly countries: readonly string[];
  readonly lights: readonly (readonly number[])[];
}

export const LIGHT_VIEWS = [
  'world',
  'china',
  'india',
  'koreas',
  'syria',
  'ukraine',
  'france',
] as const;
export type LightView = (typeof LIGHT_VIEWS)[number];

export interface LightPlace {
  readonly id: LightView;
  readonly lat: number;
  readonly lon: number;
  readonly frameKm: number;
  /** Les deux périodes qu'on y compare, par leur rang. */
  readonly from: number;
  readonly to: number;
  readonly country?: string;
  /** On y regarde la lumière elle-même, pas ce qui a changé. */
  readonly plain?: boolean;
}
export const LIGHT_PLACES: readonly LightPlace[] = [
  {
    id: 'world',
    lat: 26,
    lon: 62,
    frameKm: 3600,
    from: 0,
    to: 10,
    plain: true,
  },
  {
    id: 'china',
    lat: 32,
    lon: 114,
    frameKm: 1500,
    from: 0,
    to: 10,
    country: 'CN',
  },
  {
    id: 'india',
    lat: 23,
    lon: 80,
    frameKm: 1300,
    from: 0,
    to: 10,
    country: 'IN',
  },
  {
    id: 'koreas',
    lat: 38,
    lon: 127.4,
    frameKm: 420,
    from: 0,
    to: 10,
    country: 'KP',
    plain: true,
  },
  {
    id: 'syria',
    lat: 35,
    lon: 38,
    frameKm: 420,
    from: 5,
    to: 7,
    country: 'SY',
  },
  {
    id: 'ukraine',
    lat: 48.8,
    lon: 31.5,
    frameKm: 680,
    from: 9,
    to: 10,
    country: 'UA',
  },
  {
    id: 'france',
    lat: 46.8,
    lon: 2.6,
    frameKm: 620,
    from: 9,
    to: 10,
    country: 'FR',
  },
];
export const lightPlace = (id: string): LightPlace | undefined =>
  LIGHT_PLACES.find((place) => place.id === id);

/** Moins que cela au départ, et un rapport ne voudrait rien dire : quelques lampes de plus y font dix fois plus. */
const LEAST = 20;

/** Le pays d'un endroit ; `null` en mer, sur une terre sans code, ou hors de la carte. */
export function countryAt(
  { north, south, lands, countries }: NightLightsFile,
  codes: Uint8Array,
  lat: number,
  lon: number
): string | null {
  const row = Math.floor(((north - lat) / (north - south)) * lands.rows);
  if (row < 0 || row >= lands.rows) return null;
  const column =
    Math.floor((((lon + 540) % 360) / 360) * lands.columns) % lands.columns;
  return countries[codes[row * lands.columns + column]! - 1] ?? null;
}

/** La lumière d'un pays, ou du monde, à chaque période. */
export const lightsOf = (
  file: NightLightsFile,
  country: string | null
): readonly number[] =>
  country === null
    ? file.world
    : (file.lights[file.countries.indexOf(country)] ?? []);

/** Combien de fois la lumière d'une période à une autre ; `null` si l'on partait de presque rien. */
export function growth(
  lights: readonly number[],
  from: number,
  to: number
): number | null {
  const start = lights[from] ?? 0;
  return start < LEAST ? null : lights[to]! / start;
}

/** Les deux cartes à montrer entre deux périodes, et le mélange. */
export function mixAt(
  at: number,
  count: number
): { from: number; to: number; blend: number } {
  const from = Math.max(0, Math.min(count - 1, Math.floor(at)));
  return { from, to: Math.min(count - 1, from + 1), blend: at - from };
}

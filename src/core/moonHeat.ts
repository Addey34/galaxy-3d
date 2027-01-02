/**
 * LE CHAUD ET LE FROID DE LA LUNE (lot 73) : la température du sol d'un lieu à une heure de la journée lunaire, d'après les tables moyennes de
 * Diviner (`pnpm moonheat:generate`). Deux morceaux s'additionnent : la journée moyenne de la latitude, au quart d'heure, et l'écart du lieu à
 * cette moyenne, toutes les deux heures.
 *
 * Une « heure » partage la journée lunaire en 24 : elle dure vingt-neuf heures et demie des nôtres, et midi est l'instant où le Soleil passe
 * au plus haut.
 */
export const HEAT_PLACES = [
  'apollo-11',
  'pit',
  'tycho',
  'chang-e-4',
  'hermite',
  'haworth',
] as const;
export type HeatPlaceId = (typeof HEAT_PLACES)[number];
/** Ce qu'une visite montre : la Lune entière entre midi et la nuit, ou l'un de ces lieux. */
export const HEAT_VIEWS = ['world', ...HEAT_PLACES] as const;
export type HeatView = (typeof HEAT_VIEWS)[number];
export const isHeatPlace = (name: string): name is HeatPlaceId =>
  (HEAT_PLACES as readonly string[]).includes(name);

export interface HeatPlace {
  id: HeatPlaceId;
  lat: number;
  lon: number;
  /** Ce qu'on cadre, en km. */
  frameKm: number;
  page?: string;
}
export interface MoonHeatFile {
  retrieved: string;
  source: string;
  team: string;
  /** Les années des mesures. */
  from: number;
  to: number;
  rows: number;
  columns: number;
  /** Combien d'images de l'écart, et de quarts d'heure, dans une journée. */
  steps: number;
  quarters: number;
  /** L'octet d'un écart nul ; un pas vaut un kelvin. */
  zero: number;
  /** La moyenne des octets : un navigateur qui brouille les images qu'on relit se reconnaît là. */
  mean: number;
  /** La température du fond du puits, à l'ombre, °C. */
  pitC: number;
  /** La plus froide mesurée au fond de Hermite, °C. */
  recordC: number;
  places: readonly HeatPlace[];
}
export interface MoonHeat {
  file: MoonHeatFile;
  /** La journée moyenne de chaque latitude, du sud au nord, en dixièmes de kelvin. */
  hours: Uint16Array;
  /** L'écart de chaque case, heure par heure, du sud au nord et de 180° ouest à 180° est. */
  ground: Uint8Array;
}

/** Les couleurs, du plus froid au plus chaud, en kelvins : de plus en plus claires. */
export const HEAT_INKS = [
  [30, '#16093f'],
  [90, '#23349c'],
  [122, '#7a45c8'],
  [160, '#a8429f'],
  [220, '#cc4778'],
  [300, '#f1834c'],
  [350, '#fbbd43'],
  [395, '#fff6c2'],
] as const;

const wrap = (i: number, n: number): number => ((i % n) + n) % n;
/** Lit une suite qui fait le tour, entre deux de ses valeurs. */
const between = (x: number, n: number, read: (i: number) => number): number => {
  const k = Math.floor(x);
  return read(wrap(k, n)) * (1 - (x - k)) + read(wrap(k + 1, n)) * (x - k);
};

/** L'heure d'un lieu, de 0 à 24, quand le Soleil est au zénith à la longitude `sunLon`. */
export const moonHour = (lon: number, sunLon: number): number =>
  wrap(12 + (lon - sunLon) / 15, 24);

/** La température du sol, en kelvins. */
export function heatAt(
  { file, hours, ground }: MoonHeat,
  lat: number,
  lon: number,
  hour: number
): number {
  const { rows, columns, quarters, steps, zero } = file;
  const row = Math.max(
    0,
    Math.min(rows - 1, Math.floor(((lat + 90) / 180) * rows))
  );
  const cell =
    row * columns + wrap(Math.floor(((lon + 180) / 360) * columns), columns);
  return (
    between(
      (hour * quarters) / 24 - 0.5,
      quarters,
      (h) => hours[row * quarters + h]!
    ) /
      10 +
    between(
      (hour * steps) / 24 - 0.5,
      steps,
      (step) => ground[step * rows * columns + cell]! - zero
    )
  );
}

/** La journée d'un lieu, de minuit à minuit, et ses extrêmes, en kelvins. */
export function heatDay(
  heat: MoonHeat,
  lat: number,
  lon: number
): { day: number[]; low: number; high: number } {
  const day = Array.from({ length: 97 }, (_, i) =>
    heatAt(heat, lat, lon, i / 4)
  );
  return { day, low: Math.min(...day), high: Math.max(...day) };
}

/** Combien ce lieu est plus chaud que la moyenne de sa latitude, à cette heure. */
export function warmerThanBand(
  heat: MoonHeat,
  lat: number,
  lon: number,
  hour: number
): number {
  const { columns } = heat.file;
  let sum = 0;
  for (let c = 0; c < columns; c++)
    sum += heatAt(heat, lat, ((c + 0.5) * 360) / columns - 180, hour);
  return heatAt(heat, lat, lon, hour) - sum / columns;
}

export const celsius = (kelvin: number): number => kelvin - 273.15;

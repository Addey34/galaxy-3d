/**
 * LA TERRE QUI SE RÉCHAUFFE (lot 74) : l'écart de chaque endroit à sa température moyenne de 1951 à 1980, année par année, d'après GISTEMP
 * (`pnpm warming:generate`). Un octet par maille de 2 degrés et par an, un dixième de degré par pas, 0 = pas assez de mesures.
 */
export const WARMING_PLACES = ['arctic', 'cold-spot', 'el-nino'] as const;
export type WarmingPlaceId = (typeof WARMING_PLACES)[number];
/** L'année où l'histoire d'un lieu se voit le mieux. */
export const TOLD_YEAR: Record<WarmingPlaceId, number> = {
  arctic: 2025,
  'cold-spot': 2015,
  'el-nino': 2015,
};

export interface WarmingPlace {
  id: WarmingPlaceId;
  lat: number;
  lon: number;
  page: string;
}
export interface WarmingFile {
  retrieved: string;
  source: string;
  /** La première année. */
  first: number;
  rows: number;
  columns: number;
  zero: number;
  /** La moyenne des octets : un navigateur qui brouille les images qu'on relit se reconnaît là. */
  mean: number;
  /** Combien de mois de la dernière année sont mesurés. */
  lastMonths: number;
  /** La dernière année complète. */
  lastFull: number;
  /** L'écart moyen de ses dix dernières années complètes, au nord de 64°. */
  arcticDecade: number;
  /** La moyenne du globe publiée par la NASA, année par année. */
  globe: readonly number[];
  places: readonly WarmingPlace[];
}
export interface Warming {
  file: WarmingFile;
  /** Du sud au nord et de 180° ouest à 180° est, une année après l'autre. */
  years: Uint8Array;
}

/** Les couleurs, en degrés d'écart : du bleu au rouge par un gris clair. */
export const WARMTH_INKS = [
  [-4, '#14337d'],
  [-2, '#2f6fc0'],
  [-0.8, '#8dbbe2'],
  [0, '#ecebe7'],
  [0.8, '#f5b58a'],
  [2, '#dc4b30'],
  [4, '#8e0d28'],
  [6, '#4d0320'],
] as const;

/** Les trente premières années, auxquelles on compare les dix dernières. */
export const EARLY = [1880, 1909] as const;

export const lastYear = ({ first, globe }: WarmingFile): number =>
  first + globe.length - 1;

/** L'écart d'un endroit une année, en degrés ; `null` sans mesure. */
export function warmthAt(
  { file, years }: Warming,
  lat: number,
  lon: number,
  year: number
): number | null {
  const { rows, columns, first, zero } = file;
  const row = Math.max(
    0,
    Math.min(rows - 1, Math.floor(((lat + 90) / 180) * rows))
  );
  const column =
    ((Math.floor(((lon + 180) / 360) * columns) % columns) + columns) % columns;
  const byte = years[((year - first) * rows + row) * columns + column];
  return byte ? (byte - zero) / 10 : null;
}

/** L'histoire d'un endroit, ou du globe entier. */
export const warmthHistory = (
  warming: Warming,
  spot: { lat: number; lon: number } | null
): (number | null)[] =>
  warming.file.globe.map((globe, i) =>
    spot ? warmthAt(warming, spot.lat, spot.lon, warming.file.first + i) : globe
  );

/** La moyenne de ces années ; `null` s'il en manque plus d'une sur trois. */
export function meanOver(
  { first }: WarmingFile,
  history: readonly (number | null)[],
  from: number,
  to: number
): number | null {
  const known = history
    .slice(from - first, to - first + 1)
    .filter((value) => value !== null);
  return known.length >= ((to - from + 1) * 2) / 3
    ? known.reduce((sum, value) => sum + value, 0) / known.length
    : null;
}

/** De combien les dix dernières années complètes sont plus chaudes que les trente premières ; `null` sans mesure ancienne. */
export function warmedBy(
  { file }: Warming,
  history: readonly (number | null)[]
): number | null {
  const before = meanOver(file, history, ...EARLY);
  const now = meanOver(file, history, file.lastFull - 9, file.lastFull);
  return before === null || now === null ? null : now - before;
}

/** La couleur d'un écart, comme sur la carte. */
export function warmthInk(value: number): string {
  const last = WARMTH_INKS.length - 1;
  const k = Math.max(
    1,
    WARMTH_INKS.findIndex(([at], i) => i === last || value < at)
  );
  const [[from, a], [to, b]] = [WARMTH_INKS[k - 1]!, WARMTH_INKS[k]!];
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return `rgb(${[1, 3, 5]
    .map((at) => {
      const [x, y] = [a, b].map((ink) => parseInt(ink.slice(at, at + 2), 16));
      return Math.round(x! + (y! - x!) * share);
    })
    .join(' ')})`;
}

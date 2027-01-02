/**
 * LE TROU DANS LA COUCHE D'OZONE (lot 86) : l'ozone au-dessus de chaque point, une carte par an depuis 1979, et deux jours célèbres. Données :
 * `scripts/generate-ozone-hole.mjs`.
 */
export interface OzoneArea {
  /** La surface du trou, en millions de km² : moyenne de la saison, plus petit et plus grand jour. */
  readonly mean: number;
  readonly least: number;
  readonly most: number;
  /** Ce qu'il reste d'ozone au fond du trou, en unités Dobson. */
  readonly depth: number;
}
export const OZONE_DAYS = ['record', 'split'] as const;
export type OzoneDay = (typeof OZONE_DAYS)[number];
export interface OzoneFile {
  readonly retrieved: string;
  readonly source: string;
  readonly table: string;
  readonly pages: Readonly<Record<string, string>>;
  readonly first: number;
  readonly columns: number;
  readonly rows: number;
  /** Les cartes : une par an, puis les jours célèbres. */
  readonly count: number;
  readonly mean: number;
  /** `null` : pas de mesure cette année-là. */
  readonly years: readonly (OzoneArea | null)[];
  readonly days: Readonly<
    Record<OzoneDay, { readonly date: string; readonly area: number }>
  >;
}
export interface Ozone {
  readonly file: OzoneFile;
  /** Un octet par case, en demi-unités Dobson ; 0 : pas de mesure. Du sud au nord, de 180° ouest à 180° est. */
  readonly maps: Uint8Array;
}

/** Sous ce nombre d'unités Dobson, on parle de trou. */
export const HOLE_DOBSON = 220;
/** Une unité Dobson : l'épaisseur de l'ozone ramené au sol, en millimètres. */
export const DOBSON_MM = 0.01;

/** Les couleurs, en unités Dobson : le trou du violet au rose, le reste du bleu au vert clair. */
export const OZONE_INKS = [
  [90, '#ff8fb0'],
  [150, '#c0358f'],
  [219, '#54257f'],
  [221, '#1f4f78'],
  [320, '#2f9a93'],
  [450, '#d4e9a4'],
] as const;

export const OZONE_VIEWS = [
  'before',
  'alarm',
  'record',
  'split',
  'small',
  'now',
] as const;
export type OzoneView = (typeof OZONE_VIEWS)[number];
/** L'année de chaque moment raconté ; un jour célèbre se montre lui-même. */
const TOLD: Record<OzoneView, number | OzoneDay | null> = {
  before: 1979,
  alarm: 1985,
  record: 'record',
  split: 'split',
  small: 2019,
  now: null,
};

export const lastOzoneYear = ({ first, years }: OzoneFile): number =>
  first + years.length - 1;
/** Le rang de la carte d'un moment raconté. */
export function ozoneMap(file: OzoneFile, view: OzoneView): number {
  const told = TOLD[view];
  if (told === null) return file.years.length - 1;
  return typeof told === 'number'
    ? told - file.first
    : file.years.length + OZONE_DAYS.indexOf(told);
}
/** Le jour célèbre que montre cette carte ; `null` : une année. */
export const ozoneDay = (file: OzoneFile, map: number): OzoneDay | null =>
  OZONE_DAYS[map - file.years.length] ?? null;
/** L'année d'une carte. */
export function ozoneYear(file: OzoneFile, map: number): number {
  const day = ozoneDay(file, map);
  return day ? Number(file.days[day].date.slice(0, 4)) : file.first + map;
}
/** La surface du trou sur cette carte, en millions de km² ; `null` sans mesure. */
export function ozoneArea(file: OzoneFile, map: number): number | null {
  const day = ozoneDay(file, map);
  return day ? file.days[day].area : (file.years[map]?.mean ?? null);
}

/** L'ozone au-dessus d'un endroit, en unités Dobson ; `null` sans mesure. */
export function ozoneAt(
  { file, maps }: Ozone,
  lat: number,
  lon: number,
  map: number
): number | null {
  const { rows, columns } = file;
  const row = Math.max(
    0,
    Math.min(rows - 1, Math.floor(((lat + 90) / 180) * rows))
  );
  const column =
    ((Math.floor(((lon + 180) / 360) * columns) % columns) + columns) % columns;
  const byte = maps[(map * rows + row) * columns + column];
  return byte ? byte * 2 : null;
}

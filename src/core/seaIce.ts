/**
 * LA BANQUISE DEPUIS 1979 (lot 75) : mois par mois, les mailles de 25 km où la glace couvre au moins 15 % de la mer (NSIDC, Sea Ice Index,
 * `pnpm seaice:generate`). Un bit par maille, rangé mois de l'année par mois de l'année : chaque carte ne garde que ce qui change depuis l'année
 * d'avant.
 */
export const ICE_POLES = ['north', 'south'] as const;
export type IcePole = (typeof ICE_POLES)[number];

export interface IceGrid {
  columns: number;
  rows: number;
  /** Le coin haut gauche, en km sur la carte stéréographique du NSIDC. */
  x: number;
  y: number;
  /** Combien de blocs de `image.rows` lignes l'image livrée empile, et la moyenne de ses octets. */
  count: number;
  mean: number;
  /** L'étendue publiée, en millions de km² : douze mois, puis les années ; `null` sans mesure. */
  extent: readonly (readonly (number | null)[])[];
}
export interface SeaIceFile {
  retrieved: string;
  source: string;
  first: number;
  years: number;
  image: { columns: number; rows: number };
  poles: Record<IcePole, IceGrid>;
  pages: { threshold: string; poles: string; level: string };
}
/** Un mois : 0 à 11, et son année. */
export interface IceMonth {
  month: number;
  year: number;
}
export interface SeaIce {
  file: SeaIceFile;
  /** Les cartes elles-mêmes, une fois les changements cumulés (`unfold`). */
  bits: Record<IcePole, Uint8Array>;
}

const sizeOf = ({ columns, rows }: IceGrid): number => (columns / 8) * rows;

/** Cumule les changements, sur place : chaque carte devient entière. */
export function unfold(
  bits: Uint8Array,
  grid: IceGrid,
  years: number
): Uint8Array {
  const size = sizeOf(grid);
  for (let month = 0; month < 12; month++)
    for (let y = 1; y < years; y++) {
      const from = (month * years + y) * size;
      for (let i = from; i < from + size; i++) bits[i]! ^= bits[i - size]!;
    }
  return bits;
}

/** La carte d'un mois, adoucie d'une maille pour que son bord ne soit pas en escalier : 0 la mer, 255 la glace. */
export const icePicture = (
  ice: SeaIce,
  pole: IcePole,
  { month, year }: IceMonth
): Uint8Array =>
  picture(ice, pole, month * ice.file.years + year - ice.file.first);

/** La terre de l'Antarctique, grandes plateformes de glace comprises : une carte des mers les prend pour de l'eau. Rien au nord. */
export const landPicture = (ice: SeaIce, pole: IcePole): Uint8Array =>
  picture(ice, pole, 12 * ice.file.years);

function picture(
  { file, bits }: SeaIce,
  pole: IcePole,
  frame: number
): Uint8Array {
  const grid = file.poles[pole];
  const { columns, rows } = grid;
  const from = frame * sizeOf(grid);
  const map = bits[pole];
  const at = (c: number, r: number): number =>
    c < 0 || r < 0 || c >= columns || r >= rows
      ? 0
      : (map[from + r * (columns / 8) + (c >> 3)]! >> (c & 7)) & 1;
  const across = new Uint8Array(columns * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++)
      across[r * columns + c] = at(c - 1, r) + 2 * at(c, r) + at(c + 1, r);
  return across.map((value, i) => {
    const above = across[i - columns] ?? 0;
    const below = across[i + columns] ?? 0;
    return ((above + 2 * value + below) * 255) / 16;
  });
}

/** La place d'un lieu sur la carte d'un pôle, en mailles ; hors de la carte, une place hors de ses bornes. */
export function iceCell(
  grid: IceGrid,
  pole: IcePole,
  lat: number,
  lon: number
): { column: number; row: number } {
  const e = HUGHES.flattening;
  const skew = (p: number): number =>
    ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
  const p = (Math.abs(lat) * Math.PI) / 180;
  const rho = (HUGHES.scaleKm * Math.tan(Math.PI / 4 - p / 2)) / skew(p);
  const turn = ((lon + (pole === 'north' ? 45 : 0)) * Math.PI) / 180;
  const x = rho * Math.sin(turn);
  const y = (pole === 'north' ? -rho : rho) * Math.cos(turn);
  return { column: (x - grid.x) / CELL_KM, row: (grid.y - y) / CELL_KM };
}
export const CELL_KM = 25;
/** La projection du NSIDC (ellipsoïde de Hughes, vraie à 70°) : `scaleKm` = a·m(70°)/t(70°). */
export const HUGHES = { flattening: 0.081816153, scaleKm: 12330.7 } as const;

export const extentAt = (
  { first, poles }: SeaIceFile,
  pole: IcePole,
  { month, year }: IceMonth
): number | null => poles[pole].extent[month]![year - first] ?? null;

/** La dernière année dont ce mois est mesuré, à ce pôle. */
export const lastIceYear = (
  { first, poles }: SeaIceFile,
  pole: IcePole,
  month: number
): number =>
  first + poles[pole].extent[month]!.findLastIndex((value) => value !== null);

/** De combien l'étendue de ce mois a changé des dix premières années aux dix dernières : −0,36 pour 36 % de moins. */
export function iceChange(
  file: SeaIceFile,
  pole: IcePole,
  month: number
): { by: number; from: number; to: number } {
  const to = lastIceYear(file, pole, month);
  const mean = (from: number): number => {
    const known = file.poles[pole].extent[month]!.slice(
      from - file.first,
      from - file.first + 10
    ).filter((value) => value !== null);
    return known.reduce((sum, value) => sum + value, 0) / known.length;
  };
  return { by: mean(to - 9) / mean(file.first) - 1, from: to - 9, to };
}

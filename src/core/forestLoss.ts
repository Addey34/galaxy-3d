/**
 * LES FORÊTS QUI DISPARAISSENT, ET POURQUOI (lot 87) : la cause principale des arbres perdus, case par case, et ce que chaque pays a perdu, année
 * par année. Données : `scripts/generate-forest-loss.mjs`.
 */
/** Les groupes montrés, dans l'ordre du fichier : champs, feu, coupe, culture sur brûlis, mines et villes, nature. */
export const FOREST_GROUPS = [
  'farms',
  'fire',
  'logging',
  'shifting',
  'built',
  'nature',
] as const;
export type ForestGroup = (typeof FOREST_GROUPS)[number];
/** Leurs couleurs : cinq distinctes aussi pour un daltonien, un gris pour la nature ; et que le rendu sait montrer telles quelles (`core/filmicInk`). */
export const FOREST_INKS: Record<ForestGroup, string> = {
  farms: '#d0307f',
  fire: '#ff8a1f',
  logging: '#3987e5',
  shifting: '#c8f080',
  built: '#f4f6fb',
  nature: '#7d879a',
};
/** Les causes de la carte, dans l'ordre de leurs numéros, et le groupe de chacune. */
export const FOREST_CAUSES = [
  'farms',
  'mines',
  'shifting',
  'logging',
  'fire',
  'towns',
  'nature',
] as const;
export type ForestCause = (typeof FOREST_CAUSES)[number];
export const groupOf = (cause: ForestCause): ForestGroup =>
  cause === 'mines' || cause === 'towns' ? 'built' : cause;

export interface ForestGrid {
  readonly columns: number;
  readonly rows: number;
  readonly count: number;
  readonly mean: number;
}
/** Une surface par groupe et par an, en km². */
export type ForestHistory = readonly (readonly number[])[];
export interface ForestFile {
  readonly retrieved: string;
  readonly source: string;
  readonly paper: string;
  readonly table: string;
  readonly pages: Readonly<Record<string, string>>;
  /** Les années des surfaces ; la carte va jusqu'à `mapLast`. */
  readonly first: number;
  readonly last: number;
  readonly mapLast: number;
  readonly levels: number;
  readonly north: number;
  readonly south: number;
  readonly maps: readonly (ForestGrid & { readonly name: string })[];
  readonly lands: ForestGrid & {
    readonly north: number;
    readonly south: number;
  };
  readonly countries: readonly string[];
  readonly world: ForestHistory;
  readonly losses: Readonly<Record<string, ForestHistory>>;
}

export const FOREST_VIEWS = [
  'world',
  'amazon',
  'indonesia',
  'congo',
  'sweden',
  'siberia',
  'gold',
] as const;
export type ForestView = (typeof FOREST_VIEWS)[number];
export interface ForestPlace {
  readonly id: ForestView;
  readonly lat: number;
  readonly lon: number;
  readonly frameKm: number;
  readonly country?: string;
}
export const FOREST_PLACES: readonly ForestPlace[] = [
  { id: 'world', lat: 8, lon: -25, frameKm: 3300 },
  { id: 'amazon', lat: -9, lon: -56, frameKm: 900, country: 'BR' },
  { id: 'indonesia', lat: -0.5, lon: 107, frameKm: 720, country: 'ID' },
  { id: 'congo', lat: -1, lon: 23, frameKm: 620, country: 'CD' },
  { id: 'sweden', lat: 62, lon: 17, frameKm: 480, country: 'SE' },
  { id: 'siberia', lat: 62, lon: 122, frameKm: 900, country: 'RU' },
  { id: 'gold', lat: -12.9, lon: -70.2, frameKm: 170, country: 'PE' },
];
export const forestPlace = (id: string): ForestPlace | undefined =>
  FOREST_PLACES.find((place) => place.id === id);

/** Le rang d'une case dans une grille du nord au sud ; `null` hors de la carte. */
export function cellAt(
  { columns, rows, count }: ForestGrid,
  { north, south }: { readonly north: number; readonly south: number },
  lat: number,
  lon: number
): { row: number; column: number } | null {
  const row = Math.floor(((north - lat) / (north - south)) * rows * count);
  if (row < 0 || row >= rows * count) return null;
  const column = Math.floor((((lon + 540) % 360) / 360) * columns) % columns;
  return { row, column };
}

/** La cause écrite dans un octet de la carte ; `null` : pas d'arbres perdus. */
export const causeOf = (byte: number, levels: number): ForestCause | null =>
  byte ? (FOREST_CAUSES[Math.floor((byte - 1) / levels)] ?? null) : null;

/** La cause à cet endroit, ou dans la case touchée la plus proche, à deux cases près. */
export function causeAt(
  file: ForestFile,
  grid: ForestGrid,
  bytes: Uint8Array,
  lat: number,
  lon: number
): ForestCause | null {
  const cell = cellAt(grid, file, lat, lon);
  if (!cell) return null;
  const { columns } = grid;
  for (let reach = 0; reach <= 2; reach++)
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        if (Math.max(Math.abs(dy), Math.abs(dx)) !== reach) continue;
        const x = (cell.column + dx + columns) % columns;
        const cause = causeOf(
          bytes[(cell.row + dy) * columns + x] ?? 0,
          file.levels
        );
        if (cause) return cause;
      }
  return null;
}

/**
 * La carte prête à peindre : la part de chaque case, dans le canal de son groupe (champs, feu, coupe, brûlis), mines et villes puis nature à part. Six canaux se
 * lissent et se moyennent sans jamais inventer une cause qui n'existe pas.
 */
export function paintForest(
  bytes: Uint8Array,
  levels: number
): { main: Uint16Array; other: Uint8Array } {
  const main = new Uint16Array(bytes.length);
  const other = new Uint8Array(bytes.length * 2);
  const channel = FOREST_CAUSES.map((cause) =>
    FOREST_GROUPS.indexOf(groupOf(cause))
  );
  // La racine : un dixième de forêt perdue se voit déjà.
  const weight = Array.from({ length: levels }, (_, k) =>
    Math.round(255 * Math.sqrt((k + 0.5) / levels))
  );
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]!;
    if (!byte) continue;
    const into = channel[Math.floor((byte - 1) / levels)]!;
    const value = weight[(byte - 1) % levels]!;
    // Quatre bits par groupe, le premier en haut : le format RGBA 4444 de la carte graphique.
    if (into < 4) main[i] = Math.round(value / 17) << (12 - 4 * into);
    else other[i * 2 + into - 4] = value;
  }
  return { main, other };
}

export const historyOf = (
  file: ForestFile,
  country: string | null
): ForestHistory | null =>
  country === null ? file.world : (file.losses[country] ?? null);

/** Ce qui a été perdu en tout, et la part de chaque groupe. */
export function lossOf(history: ForestHistory): {
  total: number;
  shares: readonly number[];
} {
  const sums = history.map((years) => years.reduce((a, b) => a + b, 0));
  const total = sums.reduce((a, b) => a + b, 0);
  return { total, shares: sums.map((sum) => (total ? sum / total : 0)) };
}

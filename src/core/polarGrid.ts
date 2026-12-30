/**
 * GRILLE DE TUILES POLAIRE : module pur, testé (lot 10, 2026-12-30).
 *
 * La grille du globe découpe le sol en longitudes : au pôle, ses tuiles deviennent des coins de tarte (à 89 degrés, 1,3 km sur 23) et l'image
 * s'étire en stries. Une calotte se découpe donc dans un PLAN, la projection stéréographique polaire, où une tuile reste un carré : c'est celle des
 * mosaïques et des grilles de hauteurs publiées pour les pôles (sphère, vraie au pôle, longitude 0 vers le haut au sud, vers le bas au nord).
 *
 * Plan : `x` vers la droite, `y` vers le haut, en kilomètres, le pôle à l'origine. Une carte polaire se lit comme le sol vu du dessus, au nord
 * comme au sud : la nappe de triangles garde donc le sens de `core/tilePatch`.
 *
 * Les indices sont ceux de NOTRE calotte : au niveau `baseLevel`, 2 tuiles sur 2 autour du pôle, ligne 0 en haut, puis chacune se divise en quatre.
 * `core/tileSelection` s'emploie donc telle quelle. `serviceIndex` rend l'indice de la grille publiée, dont le pôle est au centre.
 */
import type { TileIndex, TileMatrixShape } from './tilePyramid';

export type Pole = 'south' | 'north';

export interface PolarGrid {
  pole: Pole;
  /** Rayon de la sphère de la projection. */
  radiusKm: number;
  /** Côté de la tuile de niveau 0 de la grille publiée, le pôle au centre de cette tuile. */
  rootSpanKm: number;
  /** Niveau publié où la calotte tient dans 2 tuiles sur 2. */
  baseLevel: number;
}

const DEG = Math.PI / 180;

/** La forme lue par `selectTiles` : 2 sur 2 au niveau de base. */
export const polarShape = (
  grid: PolarGrid,
  tileSizePx: number
): TileMatrixShape => ({
  columnsAtLevelZero: 2,
  rowsAtLevelZero: 2,
  tileSizePx,
  referenceLevel: grid.baseLevel,
});

/** Côté d'une tuile de ce niveau, dans le plan de projection. */
export const polarTileSpanKm = (grid: PolarGrid, level: number): number =>
  grid.rootSpanKm / 2 ** level;

/** L'indice de la grille publiée : la même tuile, comptée depuis le coin de la grille entière. */
export function serviceIndex(grid: PolarGrid, index: TileIndex): TileIndex {
  const shift = 2 ** (index.level - 1) - 2 ** (index.level - grid.baseLevel);
  return {
    level: index.level,
    row: index.row + shift,
    column: index.column + shift,
  };
}

/** Du sol au plan. */
export function toPolarPlane(
  grid: PolarGrid,
  latitudeDeg: number,
  longitudeDeg: number
): { x: number; y: number } {
  const colatitude =
    (grid.pole === 'south' ? 90 + latitudeDeg : 90 - latitudeDeg) * DEG;
  const rho = 2 * grid.radiusKm * Math.tan(colatitude / 2);
  const lon = longitudeDeg * DEG;
  return {
    x: rho * Math.sin(lon),
    y: (grid.pole === 'south' ? 1 : -1) * rho * Math.cos(lon),
  };
}

/** Du plan au sol. Au pôle exact la longitude vaut 0 : elle n'y a pas de sens. */
export function fromPolarPlane(
  grid: PolarGrid,
  x: number,
  y: number
): { latitudeDeg: number; longitudeDeg: number } {
  const colatitude =
    (2 * Math.atan(Math.hypot(x, y) / (2 * grid.radiusKm))) / DEG;
  return {
    latitudeDeg: grid.pole === 'south' ? colatitude - 90 : 90 - colatitude,
    longitudeDeg: Math.atan2(x, grid.pole === 'south' ? y : -y) / DEG,
  };
}

/** Le point du plan à la fraction (`u` vers la droite, `v` vers le BAS) d'une tuile ; hors de [0, 1], la couronne des normales. */
export function polarTilePoint(
  grid: PolarGrid,
  index: TileIndex,
  u: number,
  v: number
): { x: number; y: number } {
  const span = polarTileSpanKm(grid, index.level);
  const half = 2 ** (index.level - grid.baseLevel);
  return {
    x: (index.column + u - half) * span,
    y: (half - index.row - v) * span,
  };
}

/** La tuile de ce niveau qui porte un point du plan, et sa place dedans ; `null` hors de la calotte. */
export function polarTileAt(
  grid: PolarGrid,
  level: number,
  x: number,
  y: number
): { index: TileIndex; u: number; v: number } | null {
  const span = polarTileSpanKm(grid, level);
  const half = 2 ** (level - grid.baseLevel);
  const across = x / span + half;
  const down = half - y / span;
  const column = Math.floor(across);
  const row = Math.floor(down);
  if (row < 0 || column < 0 || row >= 2 * half || column >= 2 * half)
    return null;
  return { index: { level, row, column }, u: across - column, v: down - row };
}

/** Distance du pôle au point de la tuile le plus proche de lui : une tuile tout entière hors de l'image n'est jamais demandée. */
export function polarTileNearestKm(grid: PolarGrid, index: TileIndex): number {
  const a = polarTilePoint(grid, index, 0, 0);
  const b = polarTilePoint(grid, index, 1, 1);
  return Math.hypot(Math.max(0, a.x, -b.x), Math.max(0, b.y, -a.y));
}

/**
 * LES HAUTEURS D'UNE TUILE D'IMAGE. Une tuile de hauteurs porte `intervals` pas par côté et sert les tuiles d'image où il en reste `wanted` : la
 * tuile d'image n'y lit qu'une fenêtre, sans jamais interpoler. `has` dit quelles tuiles de hauteurs existent ; faute de la plus fine, une plus
 * grossière sert, avec moins de sommets.
 */
export function heightWindow(
  imagery: TileIndex,
  intervals: number,
  wanted: number,
  coarsest: number,
  finest: number,
  has: (index: TileIndex) => boolean
): { index: TileIndex; segments: number; x: number; y: number } | null {
  const best = Math.min(
    finest,
    Math.max(coarsest, imagery.level - Math.log2(intervals / wanted))
  );
  for (let level = best; level >= coarsest; level -= 1) {
    const step = 2 ** (imagery.level - level);
    const segments = intervals / step;
    if (segments < 4) return null;
    const row = Math.floor(imagery.row / step);
    const column = Math.floor(imagery.column / step);
    if (!has({ level, row, column })) continue;
    return {
      index: { level, row, column },
      segments,
      x: (imagery.column - column * step) * segments,
      y: (imagery.row - row * step) * segments,
    };
  }
  return null;
}

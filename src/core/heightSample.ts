/**
 * LIRE UNE ALTITUDE DANS LES TUILES DE HAUTEURS LIVRÉES, ET DIRE CE QU'ELLE EST — module pur, testé
 * (GAL-SURFACE-SCIENCE-001).
 *
 * Rien n'est ajouté ici à ce que `core/heightTile`, `core/heightPyramid` et `core/heightCoverageMask`
 * savent déjà : on choisit la tuile la plus fine qui couvre un point (la même règle que le moteur,
 * `heightTileFor`), on interpole BILINÉAIREMENT entre les quatre nœuds de la grille servie, et on
 * déclare la nature de ce qu'on a lu. Trois choses sont dites, et jamais confondues :
 *
 *  - **la grandeur** : une tuile porte un RAYON (rayon de référence du produit + valeur), pas une hauteur
 *    sur un géoïde. `verticalReferenceOf` dit par rapport à QUOI une hauteur est comptée : la sphère de
 *    référence du produit, ou l'ellipsoïde de la figure du corps quand il est franchement aplati ;
 *  - **la finesse** : pas de la grille servie (le niveau de la tuile), pas de la SOURCE (pixels par degré
 *    déclarés au manifeste), quantum de l'entier stocké. L'interpolation ne rend pas la mesure plus fine
 *    que la plus grossière des deux ;
 *  - **la nature du point** : mesuré, en transition vers la sphère de référence, sans mesure. Une grille
 *    GLOBALE n'est pas une couverture globale (GAL-ICY-WORLDS-001) ; la valeur de repli d'un point sans
 *    mesure n'est jamais rendue comme une altitude.
 */
import { coverageAt, type CoverageState } from './heightCoverageMask';
import {
  heightTileFor,
  type HeightCoverageEntry,
  type HeightSource,
} from './heightPyramid';
import { heightMetresAt, type HeightTile } from './heightTile';
import {
  flatteningOf,
  referenceRadiusKm,
  type GeoPoint,
  type Radii,
} from './surfaceGeodesy';
import {
  groundResolutionKm,
  tileBounds,
  tileIndexAt,
  type TileIndex,
  type TileMatrixShape,
} from './tilePyramid';

/** Ce que ce module lit d'un manifeste de hauteurs : un sous-ensemble structurel de `HeightManifest`. */
export interface ReliefModel {
  matrix: TileMatrixShape;
  /** Échantillons par côté d'une tuile (registre grille). */
  samples: number;
  quantumMetres: number;
  /** Rayon de la sphère de référence du produit, en km : une valeur de tuile est un rayon moins celui-là. */
  datumRadiusKm: number;
  coverage: readonly HeightCoverageEntry[];
  /** La figure du globe rendu (NAIF), ou `null` pour une sphère. */
  figure: { radiiKm: readonly [number, number, number] | null };
  /** Ellipsoïde de référence propre au produit (Encelade), quand il en déclare un. */
  elevationReference?: {
    kind: string;
    radiiKm: readonly [number, number, number];
    relative?: boolean;
  } | null;
  /** Ondulation du géoïde ajoutée par le cuiseur (la Terre) : non retirée des hauteurs lues. */
  geoid?: { minimumMetres: number; maximumMetres: number } | null;
}

/** Au-dessus de cet aplatissement, un corps est mesuré contre son ELLIPSOÏDE, sinon contre la sphère du produit. */
export const ELLIPSOID_FLATTENING_THRESHOLD = 1e-3;

/** Par rapport à quoi une hauteur est comptée. */
export interface VerticalReference {
  kind: 'sphere' | 'ellipsoid';
  /** D'où vient la surface de référence. */
  basis: 'datum-sphere' | 'elevation-reference' | 'body-figure';
  datumRadiusKm: number;
  /** Demi-axes de l'ellipsoïde de référence, `null` pour une sphère. */
  radiiKm: Radii | null;
  flattening: number;
  /** Écart du géoïde que le produit a ajouté et que la hauteur lue CONTIENT encore, ou `null`. */
  geoidUndulationM: { min: number; max: number } | null;
  /** Altitudes RELATIVES (Europe) : rattachées à aucun niveau global, elles ne se comparent pas d'une aire à l'autre. */
  relative?: boolean;
}

function allEqual(r: readonly number[]): boolean {
  return r[0] === r[1] && r[1] === r[2];
}

/**
 * La surface de référence des hauteurs lues, choisie par une règle écrite :
 *  1. le produit déclare sa propre figure (Encelade, triaxiale) : c'est elle ;
 *  2. la figure du globe rendu est aplatie de plus de `ELLIPSOID_FLATTENING_THRESHOLD` (Terre, Mars,
 *     Cérès) : l'ellipsoïde, parce qu'un rayon compté depuis une sphère mettrait les pôles 20 km « sous le
 *     sol » ;
 *  3. sinon la sphère du produit : c'est le référentiel que sa source publie (la Lune, Vénus, Mercure,
 *     Pluton, Charon).
 * Ce n'est JAMAIS un niveau de la mer : aucun corps n'a ici de géoïde (la Terre contient encore le sien).
 */
export function verticalReferenceOf(model: ReliefModel): VerticalReference {
  const geoid = model.geoid
    ? {
        min: model.geoid.minimumMetres,
        max: model.geoid.maximumMetres,
      }
    : null;
  const own = model.elevationReference?.radiiKm;
  if (own && !allEqual(own)) {
    return {
      kind: 'ellipsoid',
      basis: 'elevation-reference',
      datumRadiusKm: model.datumRadiusKm,
      radiiKm: own,
      flattening: flatteningOf(own),
      geoidUndulationM: geoid,
      ...(model.elevationReference?.relative ? { relative: true } : {}),
    };
  }
  const figure = model.figure.radiiKm;
  if (
    figure &&
    !allEqual(figure) &&
    flatteningOf(figure) > ELLIPSOID_FLATTENING_THRESHOLD
  ) {
    return {
      kind: 'ellipsoid',
      basis: 'body-figure',
      datumRadiusKm: model.datumRadiusKm,
      radiiKm: figure,
      flattening: flatteningOf(figure),
      geoidUndulationM: geoid,
    };
  }
  return {
    kind: 'sphere',
    basis: 'datum-sphere',
    datumRadiusKm: model.datumRadiusKm,
    radiiKm: null,
    flattening: 0,
    geoidUndulationM: geoid,
  };
}

/** Rayon de la surface de référence dans la direction d'un point, en km. */
export function referenceSurfaceKm(
  reference: VerticalReference,
  point: GeoPoint
): number {
  return referenceRadiusKm(point, reference.radiiKm, reference.datumRadiusKm);
}

/** Rayon du sol (km) pour une valeur de tuile (m) : le rayon du produit, jamais une hauteur. */
export function groundRadiusKm(
  reference: VerticalReference,
  valueMetres: number
): number {
  return reference.datumRadiusKm + valueMetres / 1000;
}

/** Hauteur du sol au-dessus de la surface de référence, en mètres. */
export function heightAboveReferenceM(
  reference: VerticalReference,
  point: GeoPoint,
  valueMetres: number
): number {
  return (
    (groundRadiusKm(reference, valueMetres) -
      referenceSurfaceKm(reference, point)) *
    1000
  );
}

/** Longitude ramenée dans [−180, 180[ : la convention de `tileIndexAt`. */
export function normalizeLongitude(longitudeDeg: number): number {
  return ((((longitudeDeg + 180) % 360) + 360) % 360) - 180;
}

/** Niveau le plus fin que déclare le manifeste. */
export function finestLevel(model: ReliefModel): number {
  let finest = 0;
  for (const entry of model.coverage)
    for (const level of entry.levels) finest = Math.max(finest, level);
  return finest;
}

/**
 * Les tuiles de hauteurs qui couvrent un point, de la plus fine (au plus `ceiling`) à la plus grossière :
 * la première à lire, puis les REPLIS si elle manque. La règle est celle du moteur (`heightTileFor`),
 * donc une aire nommée l'emporte sur le socle et un point hors de toute aire retombe sur le socle.
 */
export function sourcesAt(
  point: GeoPoint,
  model: ReliefModel,
  ceiling: number = finestLevel(model)
): HeightSource[] {
  const found: HeightSource[] = [];
  const floor = model.matrix.referenceLevel ?? 0;
  let level = ceiling;
  while (level >= floor) {
    const imagery = tileIndexAt(
      level,
      point.latitudeDeg,
      point.longitudeDeg,
      model.matrix
    );
    const hit = heightTileFor(imagery, model.coverage, model.matrix);
    if (!hit) break;
    found.push(hit);
    level = hit.index.level - 1;
  }
  return found;
}

/**
 * Altitude (m, brute de la tuile : rayon moins celui du produit) en un point DE LA TUILE, interpolée
 * bilinéairement entre les quatre nœuds de la grille servie. Les nœuds appartiennent à la tuile
 * (registre grille : le bord y est), donc aucune voisine n'est lue, même sur un bord ou à l'antiméridien.
 */
export function interpolateTileM(
  tile: HeightTile,
  index: TileIndex,
  model: ReliefModel,
  point: GeoPoint
): number {
  const bounds = tileBounds(index, model.matrix);
  const n = tile.samples;
  const lon = normalizeLongitude(point.longitudeDeg);
  const fx = ((lon - bounds.west) / (bounds.east - bounds.west)) * (n - 1);
  const fy =
    ((bounds.north - point.latitudeDeg) / (bounds.north - bounds.south)) *
    (n - 1);
  const x = Math.min(n - 1, Math.max(0, fx));
  const y = Math.min(n - 1, Math.max(0, fy));
  const x0 = Math.min(n - 2, Math.floor(x));
  const y0 = Math.min(n - 2, Math.floor(y));
  const tx = x - x0;
  const ty = y - y0;
  const v00 = heightMetresAt(tile, x0, y0);
  const v10 = heightMetresAt(tile, x0 + 1, y0);
  const v01 = heightMetresAt(tile, x0, y0 + 1);
  const v11 = heightMetresAt(tile, x0 + 1, y0 + 1);
  return (
    v00 * (1 - tx) * (1 - ty) +
    v10 * tx * (1 - ty) +
    v01 * (1 - tx) * ty +
    v11 * tx * ty
  );
}

/** Pas de la grille servie à un niveau, en mètres (à l'équateur). */
export function servedPitchM(level: number, model: ReliefModel): number {
  return groundResolutionKm(level, model.datumRadiusKm, model.matrix) * 1000;
}

/** Pas de la SOURCE d'une entrée, en mètres (à l'équateur), ou `null` quand le manifeste ne le déclare pas. */
export function nativePitchM(
  entry: HeightCoverageEntry,
  model: ReliefModel
): number | null {
  const ppd = entry.sourcePixelsPerDegree;
  if (!(typeof ppd === 'number' && ppd > 0)) return null;
  return ((2 * Math.PI * model.datumRadiusKm * 1000) / 360 / ppd) as number;
}

/** Finesse effective : la plus grossière du pas servi et du pas de la source. */
export function effectivePitchM(
  servedM: number,
  nativeM: number | null
): number {
  return nativeM === null ? servedM : Math.max(servedM, nativeM);
}

/**
 * Nature d'un point selon le MASQUE de couverture du produit : `measured` s'il n'a pas de masque (tout le
 * globe est mesuré, ou comblé et déclaré tel), sinon l'état de la cellule qui le porte.
 */
export function measurementAt(
  model: ReliefModel,
  point: GeoPoint
): CoverageState {
  const partial = model.coverage.find(
    (entry) => entry.measurement
  )?.measurement;
  return partial
    ? coverageAt(partial.mask, point.latitudeDeg, point.longitudeDeg)
    : 'measured';
}

/**
 * Altitude brute lue SANS réseau, dans les tuiles que `peek` tient déjà (le rendu les a posées), ou `null`.
 * Sert à poser un point de visée sur le relief affiché sans demander un octet de plus.
 */
export function peekValueM(
  point: GeoPoint,
  model: ReliefModel,
  peek: (index: TileIndex) => HeightTile | undefined
): number | null {
  for (const source of sourcesAt(point, model)) {
    const tile = peek(source.index);
    if (tile) return interpolateTileM(tile, source.index, model, point);
  }
  return null;
}

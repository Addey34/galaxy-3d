/**
 * QUELLE TUILE DE HAUTEURS POUR QUELLE TUILE D'IMAGERIE — module pur, testé (lot 9, phase 9D).
 *
 * Les hauteurs et l'imagerie partagent la MÊME pyramide (`core/tilePyramid.ts`), mais pas la
 * même couverture : les hauteurs sont un socle GLOBAL grossier plus quelques aires NOMMÉES
 * fines, parce qu'un globe de hauteurs 16 bits pèse 67 Mo au niveau 4 et 1,07 Go au niveau 6,
 * par version retenue sur un hébergement dont le quota a déjà sauté une fois.
 *
 * Deux conséquences, et ce module les tient toutes les deux :
 *
 *  - **la couverture est DÉCLARÉE, jamais sondée.** Demander une tuile absente reviendrait à
 *    recevoir la page SPA en HTTP 200 (`firebase.json` réécrit toute adresse inconnue), donc à
 *    chercher une erreur là où il n'y en a pas. On calcule la tuile à demander à partir du
 *    manifeste, et on ne demande rien d'autre ;
 *  - **une tuile d'imagerie fine lit un SOUS-RECTANGLE de sa tuile de hauteurs ancêtre**, à
 *    l'échantillon près, sans interpolation : les deux grilles sont alignées par construction
 *    (registre grille, 2^n échantillons par côté plus un), ce qui garantit aussi que deux
 *    carreaux voisins partagent exactement les mêmes hauteurs sur leur bord commun.
 */
import type { HeightCoverageMask } from './heightCoverageMask';
import {
  tileBounds,
  type TileBounds,
  type TileIndex,
  type TileMatrixShape,
  WMTS_EQUIRECTANGULAR_2x1,
} from './tilePyramid';

/** Une entrée de couverture du manifeste : les niveaux cuits, et où. */
export interface HeightCoverageEntry {
  /** Niveaux réellement cuits pour cette entrée, croissants. */
  levels: readonly number[];
  /** Emprise cuite. Absente pour le socle global. */
  bounds?: TileBounds;
  /** Nom publié de l'aire, quand c'en est une (répertoire de nomenclature de l'UAI). */
  areaName?: string;
  /**
   * Finesse de la SOURCE de cette entrée, en pixels par degré, déclarée par le cuiseur (GAL-SURFACE-SCIENCE-001) :
   * la mesure native, que la grille servie peut sur-échantillonner sans rien ajouter. Absente d'un ancien manifeste.
   */
  sourcePixelsPerDegree?: number;
  /**
   * Le disque publié de la formation (centre et rayon du répertoire de l'UAI), à ne pas confondre avec l'emprise
   * cuite, un rectangle qui la déborde largement (celle de Sputnik Planitia couvre 95° de large). Le bandeau ne
   * nomme l'aire que sous la visée qui est dans ce disque, élargi de 25 % comme l'emprise.
   */
  areaDisk?: { latitudeDeg: number; longitudeDeg: number; radiusKm: number };
  /**
   * Part de l'aire de cette entrée COMBLÉE faute de mesure (0 à 1), déclarée par le cuiseur (trous de
   * l'altimétrie de Magellan, GAL-PLANETARY-RELIEF-001) : jamais présentée comme une mesure.
   */
  filledFraction?: number;
  /**
   * Une grille globale n'est pas une couverture complète (GAL-ICY-WORLDS-001) : la part mesurée, celle de la
   * transition interpolée vers la sphère de référence et celle sans mesure, et le masque qui dit laquelle
   * s'applique en un point. Présent sur le socle d'un relief partiellement mesuré (Pluton, Charon).
   */
  measurement?: HeightMeasurement;
}

/** Ce qu'un relief partiellement mesuré déclare de sa couverture, parts pondérées par l'aire. */
export interface HeightMeasurement {
  measuredFraction: number;
  edgeFraction: number;
  noneFraction: number;
  /** Largeur, en km, de la transition qui ramène la dernière mesure vers la sphère de référence. */
  transitionKm: number;
  mask: HeightCoverageMask;
}

/** La tuile de hauteurs retenue, et l'entrée de couverture qui la fournit. */
export interface HeightSource {
  index: TileIndex;
  entry: HeightCoverageEntry;
}

/**
 * Tuile de hauteurs à employer pour une tuile d'imagerie, ou `null` si rien ne la couvre.
 *
 * On ne retient qu'un niveau INFÉRIEUR OU ÉGAL à celui de l'imagerie : un niveau plus fin
 * couvrirait le quart du carreau, et il en faudrait quatre. À couverture égale, le niveau le
 * plus fin gagne — c'est ce qui fait qu'une aire nommée l'emporte sur le socle.
 */
export function heightTileFor(
  imagery: TileIndex,
  coverage: readonly HeightCoverageEntry[],
  shape: TileMatrixShape = WMTS_EQUIRECTANGULAR_2x1
): HeightSource | null {
  let byShape = KNOWN.get(coverage);
  if (!byShape) KNOWN.set(coverage, (byShape = new WeakMap()));
  let known = byShape.get(shape);
  if (!known) byShape.set(shape, (known = new Map()));
  const key = (imagery.row * 2 ** 22 + imagery.column) * 32 + imagery.level;
  let found = known.get(key);
  if (found === undefined) {
    if (known.size >= KNOWN_MAX) known.clear();
    found = searchHeightTile(imagery, coverage, shape);
    known.set(key, found);
  }
  return found;
}

/**
 * Les réponses déjà calculées : le moteur pose la question pour chaque carreau à CHAQUE image, et la couverture de la Terre compte
 * des centaines d'emprises. Sans mémoire, 8 ms par image au-dessus de Paris, la moitié du temps (mesuré le 2026-12-30). Une couverture
 * chargée ne change plus : sa réponse non plus.
 */
const KNOWN = new WeakMap<
  readonly HeightCoverageEntry[],
  WeakMap<TileMatrixShape, Map<number, HeightSource | null>>
>();
/** Une longue promenade ne fait pas grossir la mémoire sans fin. */
const KNOWN_MAX = 20_000;

function searchHeightTile(
  imagery: TileIndex,
  coverage: readonly HeightCoverageEntry[],
  shape: TileMatrixShape
): HeightSource | null {
  let best: { level: number; entry: HeightCoverageEntry } | null = null;
  for (const entry of coverage) {
    if (entry.bounds && !containsTile(entry.bounds, imagery, shape)) continue;
    for (const level of entry.levels) {
      if (level > imagery.level) continue;
      if (best === null || level > best.level) best = { level, entry };
    }
  }
  if (best === null) return null;
  const shift = imagery.level - best.level;
  return {
    index: {
      level: best.level,
      row: Math.floor(imagery.row / 2 ** shift),
      column: Math.floor(imagery.column / 2 ** shift),
    },
    entry: best.entry,
  };
}

/**
 * Les hauteurs et l'imagerie décrivent-elles la MÊME grille (lot 48) ? Une tuile d'imagerie ne
 * désigne sa tuile de hauteurs que par son indice : sur deux grilles différentes (Trek 2 × 1 au
 * niveau 0, GIBS 10 × 5 au niveau 3), le même indice tombe ailleurs sur le globe, et le relief
 * serait posé à côté de son image sans que rien ne le dise. La taille des tuiles en pixels n'y
 * entre pas : une tuile de hauteurs a ses propres échantillons.
 */
export function sameGrid(a: TileMatrixShape, b: TileMatrixShape): boolean {
  return (
    a.columnsAtLevelZero === b.columnsAtLevelZero &&
    a.rowsAtLevelZero === b.rowsAtLevelZero &&
    (a.referenceLevel ?? 0) === (b.referenceLevel ?? 0)
  );
}

/** L'emprise d'une tuile d'imagerie tient-elle ENTIÈREMENT dans une emprise cuite ? */
function containsTile(
  bounds: TileBounds,
  imagery: TileIndex,
  shape: TileMatrixShape = WMTS_EQUIRECTANGULAR_2x1
): boolean {
  const tile = tileBounds(imagery, shape);
  // Tolérance d'un millionième de degré : les bornes viennent d'un JSON et les emprises d'un
  // calcul en virgule flottante, et un carreau qui touche exactement le bord de l'aire doit
  // être accepté (c'est le cas de tous les carreaux de bord, par construction).
  const epsilon = 1e-6;
  return (
    tile.west >= bounds.west - epsilon &&
    tile.east <= bounds.east + epsilon &&
    tile.south >= bounds.south - epsilon &&
    tile.north <= bounds.north + epsilon
  );
}

/** Le sous-rectangle d'échantillons qu'une tuile d'imagerie occupe dans sa tuile de hauteurs. */
export interface HeightWindow {
  /** Colonne et ligne du premier échantillon, dans la tuile de hauteurs. */
  x0: number;
  y0: number;
  /**
   * Intervalles couverts : le rectangle compte donc `span + 1` échantillons par côté. Sous 1, le carreau tient
   * ENTRE deux échantillons et ses bornes sont fractionnaires : l'appelant interpole.
   */
  span: number;
}

/**
 * Place d'une tuile d'imagerie dans sa tuile de hauteurs, en échantillons.
 *
 * Une tuile d'imagerie plus fine qu'un intervalle reçoit une fenêtre FRACTIONNAIRE : son sol est la facette
 * que son parent dessine déjà entre les deux mêmes échantillons, aucune finesse n'est ajoutée. La rendre PLATE
 * la posait à l'altitude de référence, à des kilomètres du sol mesuré : à Montpellier, les tuiles les plus
 * proches passaient 2,9 km au-dessus de la caméra et le sol se trouait (GAL-SURFACE-STREAMING-RESILIENCE-001).
 *
 * `null` quand la tuile est plus grossière que celle de hauteurs, ou que le découpage ne tombe pas juste.
 */
export function heightWindow(
  imagery: TileIndex,
  height: TileIndex,
  samples: number
): HeightWindow | null {
  const shift = imagery.level - height.level;
  if (shift < 0) return null;
  const factor = 2 ** shift;
  const span = (samples - 1) / factor;
  if (span >= 1 && !Number.isInteger(span)) return null;
  return {
    x0: (imagery.column - height.column * factor) * span,
    y0: (imagery.row - height.row * factor) * span,
    span,
  };
}

/**
 * Nombre de segments du maillage d'un carreau : le plus grand diviseur de `span` par puissance
 * de deux qui reste sous le plafond.
 *
 * Diviser par une puissance de deux garantit que les sommets retenus tombent EXACTEMENT sur des
 * échantillons de hauteur, donc que deux carreaux voisins gardent le même bord.
 */
export function patchSegments(span: number, cap: number): number {
  let segments = Math.max(1, span);
  while (segments > cap && segments % 2 === 0) segments /= 2;
  return Math.max(1, segments);
}

/**
 * Le nom de l'aire d'une entrée de couverture, seulement si la visée est DANS son disque publié (élargi de 25 %).
 * L'emprise cuite est un rectangle qui déborde la formation : sous Burney, le bandeau disait « aire nommée Sputnik
 * Planitia » (première plongée sur Pluton, GAL-ICY-WORLDS-001). Sans disque déclaré, le nom reste (anciens
 * manifestes). Plancher d'un demi-degré d'arc : une aire de quelques mètres (Statio Tranquillitatis, 0,01 km) est
 * cuite dans une boîte d'au moins ce rayon, et la nommer ne demande pas de viser à quelques mètres près.
 */
export function areaNameUnder(
  entry: HeightCoverageEntry,
  centre: { latitudeDeg: number; longitudeDeg: number },
  radiusKm: number
): string | null {
  if (!entry.areaName) return null;
  const disk = entry.areaDisk;
  if (!disk) return entry.areaName;
  const r = Math.PI / 180;
  const c =
    Math.sin(centre.latitudeDeg * r) * Math.sin(disk.latitudeDeg * r) +
    Math.cos(centre.latitudeDeg * r) *
      Math.cos(disk.latitudeDeg * r) *
      Math.cos((centre.longitudeDeg - disk.longitudeDeg) * r);
  const distanceKm = radiusKm * Math.acos(Math.min(1, Math.max(-1, c)));
  return distanceKm <= Math.max(disk.radiusKm * 1.25, radiusKm * 0.5 * r)
    ? entry.areaName
    : null;
}

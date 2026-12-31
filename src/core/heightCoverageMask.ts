/**
 * LE MASQUE DE COUVERTURE D'UN RELIEF PARTIELLEMENT MESURÉ — module pur, testé (GAL-ICY-WORLDS-001).
 *
 * Une grille globale n'est pas une couverture complète : le MNT de New Horizons n'est mesuré que sur
 * 45 % de Pluton et de Charon, le reste de la grille est la valeur absente. Le cuiseur n'invente rien
 * là-dessus : les échantillons sans mesure valent la sphère de référence, et une transition de largeur
 * déclarée ramène la dernière mesure vers elle. Ce module lit le MASQUE que le cuiseur écrit au manifeste
 * (cellules de `cellDeg` degrés, 2 bits chacune) pour que l'application puisse DIRE, sous la caméra, si
 * le sol qu'elle dessine est mesuré, en bordure de la zone mesurée, ou absent.
 *
 * Le masque est conservateur dans les deux sens (`scripts/icy-sources.mjs`, `buildCoverageMask`) : une
 * cellule n'est « mesurée » que si TOUS ses échantillons le sont, ni « sans mesure » si l'un d'eux est
 * mesuré ou en transition.
 */

/** Ce que le relief est, en un point : une mesure, une interpolation de bord, ou rien. */
export type CoverageState = 'measured' | 'edge' | 'none';

const STATES: readonly CoverageState[] = ['measured', 'edge', 'none'];

export interface HeightCoverageMask {
  cellDeg: number;
  columns: number;
  rows: number;
  /** Longitude Est de la première colonne (−180) et latitude de la première rangée (90). */
  westDeg: number;
  northDeg: number;
  /** Un état (0, 1, 2) par cellule, rangées du nord au sud, de l'ouest à l'est. */
  cells: Uint8Array;
  /** Masques plus fins de petites aires (Europe, lot 20), lus AVANT le globe là où ils portent. */
  locals?: readonly HeightCoverageMask[];
}

interface RawMask {
  cellDeg?: unknown;
  columns?: unknown;
  rows?: unknown;
  westDeg?: unknown;
  northDeg?: unknown;
  data?: unknown;
  locals?: unknown;
}

/**
 * Décode le masque du manifeste, ou lève : un masque à moitié lu dirait au visiteur qu'un sol est
 * mesuré quand il ne l'est pas, ce qui est pire qu'un relief absent.
 */
export function decodeCoverageMask(
  raw: unknown,
  local = false
): HeightCoverageMask {
  const mask = (raw ?? {}) as RawMask;
  const positive = (value: unknown, name: string): number => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
      throw new Error(`masque de couverture : ${name} invalide`);
    return value;
  };
  const cellDeg = positive(mask.cellDeg, 'taille de cellule');
  const columns = positive(mask.columns, 'colonnes');
  const rows = positive(mask.rows, 'rangées');
  if (
    !Number.isInteger(columns) ||
    !Number.isInteger(rows) ||
    (!local &&
      (Math.abs(columns * cellDeg - 360) > 1e-9 ||
        Math.abs(rows * cellDeg - 180) > 1e-9))
  )
    throw new Error(
      'masque de couverture : les cellules ne couvrent pas le globe'
    );
  if (typeof mask.data !== 'string')
    throw new Error('masque de couverture : données absentes');
  const binary = atob(mask.data);
  if (binary.length !== Math.ceil((columns * rows) / 4))
    throw new Error(
      `masque de couverture : ${binary.length} octets pour ${columns * rows} cellules`
    );
  const cells = new Uint8Array(columns * rows);
  for (let k = 0; k < cells.length; k += 1) {
    const state = (binary.charCodeAt(k >> 2) >> ((k & 3) * 2)) & 3;
    if (state > 2) throw new Error('masque de couverture : état inconnu');
    cells[k] = state;
  }
  if (
    local &&
    (typeof mask.westDeg !== 'number' || typeof mask.northDeg !== 'number')
  )
    throw new Error('masque de couverture : masque local sans coin');
  return {
    cellDeg,
    columns,
    rows,
    westDeg: typeof mask.westDeg === 'number' ? mask.westDeg : -180,
    northDeg: typeof mask.northDeg === 'number' ? mask.northDeg : 90,
    cells,
    ...(!local && Array.isArray(mask.locals)
      ? { locals: mask.locals.map((entry) => decodeCoverageMask(entry, true)) }
      : {}),
  };
}

/** L'état du relief en un point (latitude planétocentrique, longitude Est, en degrés). */
export function coverageAt(
  mask: HeightCoverageMask,
  latitudeDeg: number,
  longitudeDeg: number
): CoverageState {
  for (const area of mask.locals ?? []) {
    const east =
      ((((longitudeDeg - area.westDeg) % 360) + 360) % 360) / area.cellDeg;
    const south = (area.northDeg - latitudeDeg) / area.cellDeg;
    if (south >= 0 && south < area.rows && east < area.columns)
      return STATES[
        area.cells[Math.floor(south) * area.columns + Math.floor(east)]!
      ]!;
  }
  const wrapped =
    ((((longitudeDeg - mask.westDeg) % 360) + 360) % 360) + mask.westDeg;
  const column = Math.min(
    mask.columns - 1,
    Math.max(0, Math.floor((wrapped - mask.westDeg) / mask.cellDeg))
  );
  const row = Math.min(
    mask.rows - 1,
    Math.max(0, Math.floor((mask.northDeg - latitudeDeg) / mask.cellDeg))
  );
  return STATES[mask.cells[row * mask.columns + column]!]!;
}

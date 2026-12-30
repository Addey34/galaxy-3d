/**
 * UNE TUILE DE NOTRE GRILLE FAITE DE CARREAUX WEB MERCATOR (lot 7, 2026-12-30). Module pur, aucun réseau.
 *
 * Nos tuiles sont en longitude et latitude ; un fond de carte national (l'USGS) sert les siennes en Web Mercator.
 * Il sait aussi rendre n'importe quelle emprise, mais en la recalculant : 1 à 10 s par image, contre 10 ms pour un
 * carreau tout prêt (mesuré le 2026-12-30). On prend donc les carreaux et on les étire en latitude, un par un.
 *
 * Étirer chaque carreau d'un seul geste est exact à moins d'un centimètre près du sol : sur les 0,0055° d'un carreau
 * de niveau 16, la courbure de la projection ne vaut que Δφ²/8 · tan φ.
 */
import type { TileBounds } from './tilePyramid';

/** Un carreau de la source, et le rectangle ENTIER de pixels qu'il remplit dans la tuile. */
export interface MercatorPiece {
  readonly zoom: number;
  readonly column: number;
  readonly row: number;
  /** `[x, y, largeur, hauteur]` dans le carreau, en fractions de son côté, l'origine en haut à gauche. */
  readonly source: readonly [number, number, number, number];
  /** `[x, y, largeur, hauteur]` dans la tuile, en pixels entiers : deux voisins se touchent sans joint. */
  readonly target: readonly [number, number, number, number];
}

const RAD = Math.PI / 180;

/** Ordonnée Web Mercator d'une latitude, 0 au nord, 1 au sud. */
export function mercatorY(latitudeDeg: number): number {
  const phi = latitudeDeg * RAD;
  return (1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2;
}

/** Latitude d'une ordonnée Web Mercator. */
export function mercatorLatitude(y: number): number {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD;
}

/** Les carreaux qui recouvrent cette emprise, au zoom dont la finesse atteint celle de la tuile. */
export function mercatorPieces(
  bounds: TileBounds,
  sizePx: number,
  maxZoom: number,
  sourceTilePx = 256
): MercatorPiece[] {
  const lonSpan = bounds.east - bounds.west;
  const latSpan = bounds.north - bounds.south;
  const wanted = Math.log2(((360 / lonSpan) * sizePx) / sourceTilePx);
  const zoom = Math.max(0, Math.min(maxZoom, Math.ceil(wanted - 1e-6)));
  const count = 2 ** zoom;
  const x = (lon: number) => ((lon + 180) / 360) * count;
  const y = (lat: number) => mercatorY(lat) * count;
  const px = (lon: number) =>
    Math.round(((lon - bounds.west) / lonSpan) * sizePx);
  const py = (lat: number) =>
    Math.round(((bounds.north - lat) / latSpan) * sizePx);
  const clamp = (value: number) => Math.min(sizePx, Math.max(0, value));
  const unit = (value: number) => Math.min(1, Math.max(0, value));

  const pieces: MercatorPiece[] = [];
  const firstRow = Math.floor(y(bounds.north) + 1e-9);
  const lastRow = Math.ceil(y(bounds.south) - 1e-9) - 1;
  const firstColumn = Math.floor(x(bounds.west) + 1e-9);
  const lastColumn = Math.ceil(x(bounds.east) - 1e-9) - 1;
  for (let row = firstRow; row <= lastRow; row += 1) {
    const top = clamp(py(mercatorLatitude(row / count)));
    const bottom = clamp(py(mercatorLatitude((row + 1) / count)));
    if (bottom <= top) continue;
    // La part du carreau est relue DEPUIS les pixels entiers : l'arrondi étire, il ne décale rien.
    const latAt = (pixel: number) => bounds.north - (pixel / sizePx) * latSpan;
    const sy0 = unit(y(latAt(top)) - row);
    const sy1 = unit(y(latAt(bottom)) - row);
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const left = clamp(px((column / count) * 360 - 180));
      const right = clamp(px(((column + 1) / count) * 360 - 180));
      if (right <= left) continue;
      const lonAt = (pixel: number) => bounds.west + (pixel / sizePx) * lonSpan;
      const sx0 = unit(x(lonAt(left)) - column);
      const sx1 = unit(x(lonAt(right)) - column);
      pieces.push({
        zoom,
        column: ((column % count) + count) % count,
        row,
        source: [sx0, sy0, sx1 - sx0, sy1 - sy0],
        target: [left, top, right - left, bottom - top],
      });
    }
  }
  return pieces;
}

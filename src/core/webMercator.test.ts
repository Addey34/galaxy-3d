import { describe, expect, it } from 'vitest';
import { tileBounds, tileMatrix } from './tilePyramid';
import { mercatorLatitude, mercatorPieces, mercatorY } from './webMercator';

const GRID = { columnsAtLevelZero: 2, rowsAtLevelZero: 1, tileSizePx: 256 };

/** La tuile de notre grille sous un lieu. */
function boundsAt(level: number, lon: number, lat: number) {
  const { rows, columns } = tileMatrix(level, GRID);
  return tileBounds(
    {
      level,
      row: Math.floor(((90 - lat) / 180) * rows),
      column: Math.floor(((lon + 180) / 360) * columns),
    },
    GRID
  );
}

describe('une tuile faite de carreaux Web Mercator', () => {
  it('retrouve le carreau publié de Manhattan', () => {
    // 40,73° N, 73,99° O au niveau 16 : colonne 19 298, ligne 24 636 (calcul indépendant, en mètres EPSG:3857).
    const n = 2 ** 16;
    expect(Math.floor(mercatorY(40.73) * n)).toBe(24636);
    expect(mercatorLatitude(mercatorY(40.73))).toBeCloseTo(40.73, 10);
    const pieces = mercatorPieces(boundsAt(15, -73.99, 40.73), 256, 16);
    expect(new Set(pieces.map((p) => p.zoom))).toEqual(new Set([16]));
    expect(pieces.some((p) => p.column === 19298 && p.row === 24636)).toBe(
      true
    );
  });

  it.each([
    [14, -73.99, 40.73],
    [15, -157.86, 21.31],
    [15, -122.4, 48.9],
    [15, -66.1, 18.46],
  ])('couvre chaque pixel une fois, au niveau %i', (level, lon, lat) => {
    const covered = new Uint8Array(256 * 256);
    const pieces = mercatorPieces(boundsAt(level, lon, lat), 256, 16);
    for (const { target } of pieces)
      for (let y = target[1]; y < target[1] + target[3]; y += 1)
        for (let x = target[0]; x < target[0] + target[2]; x += 1)
          covered[y * 256 + x]! += 1;
    expect(covered.every((n) => n === 1)).toBe(true);
    // Deux colonnes au plus, trois lignes au plus : le coût réseau d'une tuile.
    expect(pieces.length).toBeLessThanOrEqual(4);
  });

  it('met chaque lieu à sa place, au demi-pixel de l’arrondi près', () => {
    const bounds = boundsAt(14, -112.1, 36.06);
    for (const piece of mercatorPieces(bounds, 256, 16)) {
      const [sx, sy, sw, sh] = piece.source;
      const [tx, ty, tw, th] = piece.target;
      const n = 2 ** piece.zoom;
      for (const f of [0, 0.5, 1]) {
        const lat = mercatorLatitude((piece.row + sy + f * sh) / n);
        const lon = ((piece.column + sx + f * sw) / n) * 360 - 180;
        const y = ((bounds.north - lat) / (bounds.north - bounds.south)) * 256;
        const x = ((lon - bounds.west) / (bounds.east - bounds.west)) * 256;
        expect(Math.abs(y - (ty + f * th))).toBeLessThan(0.51);
        expect(Math.abs(x - (tx + f * tw))).toBeLessThan(0.51);
      }
    }
  });

  it('ne demande jamais plus fin que ce que la source publie', () => {
    const pieces = mercatorPieces(boundsAt(17, -73.99, 40.73), 256, 16);
    expect(pieces.every((p) => p.zoom === 16)).toBe(true);
  });
});

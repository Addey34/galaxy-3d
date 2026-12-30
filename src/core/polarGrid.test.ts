import { describe, expect, it } from 'vitest';
import { buildTilePatch } from './tilePatch';
import {
  fromPolarPlane,
  heightWindow,
  polarShape,
  polarTileAt,
  polarTileNearestKm,
  polarTilePoint,
  polarTileSpanKm,
  serviceIndex,
  toPolarPlane,
  type PolarGrid,
} from './polarGrid';
import { tileMatrix } from './tilePyramid';

const SOUTH: PolarGrid = {
  pole: 'south',
  radiusKm: 1737.4,
  rootSpanKm: 2191.86,
  baseLevel: 4,
};
const NORTH: PolarGrid = { ...SOUTH, pole: 'north' };

describe('grille polaire', () => {
  it('va du sol au plan et en revient, aux deux pôles', () => {
    for (const grid of [SOUTH, NORTH])
      for (const [lat, lon] of [
        [86, 12],
        [89.67, 129.78],
        [85.5, -170],
      ] as const) {
        const latitudeDeg = grid.pole === 'south' ? -lat : lat;
        const { x, y } = toPolarPlane(grid, latitudeDeg, lon);
        const back = fromPolarPlane(grid, x, y);
        expect(back.latitudeDeg).toBeCloseTo(latitudeDeg, 9);
        expect(back.longitudeDeg).toBeCloseTo(lon, 9);
      }
  });

  it('place Malapert et le site d’IM-1 là où les cartes publiées les mettent', () => {
    // Emprises publiées par NASA Trek dans la même projection : x de −23,3 à 0,7 km et y de 84,8 à 162,4 km ; x de 4,9 à 10,1 km et y vers 300 km.
    const malapert = toPolarPlane(SOUTH, -86, 356);
    expect(malapert.x).toBeGreaterThan(-23.4);
    expect(malapert.x).toBeLessThan(0.7);
    expect(malapert.y).toBeGreaterThan(84.7);
    expect(malapert.y).toBeLessThan(162.5);
    const im1 = toPolarPlane(SOUTH, -80.13, 1.44);
    expect(im1.x).toBeGreaterThan(4.9);
    expect(im1.x).toBeLessThan(10.1);
    expect(im1.y).toBeGreaterThan(297.3);
    expect(im1.y).toBeLessThan(302.6);
  });

  it('range deux tuiles sur deux autour du pôle, comptées depuis le centre de la grille publiée', () => {
    expect(tileMatrix(4, polarShape(SOUTH, 256))).toMatchObject({
      rows: 2,
      columns: 2,
    });
    expect(tileMatrix(11, polarShape(SOUTH, 256)).rows).toBe(256);
    expect(serviceIndex(SOUTH, { level: 4, row: 0, column: 1 })).toEqual({
      level: 4,
      row: 7,
      column: 8,
    });
    expect(serviceIndex(SOUTH, { level: 11, row: 128, column: 127 })).toEqual({
      level: 11,
      row: 1024,
      column: 1023,
    });
  });

  it('retrouve la tuile d’un point et ce point dans la tuile', () => {
    const { x, y } = toPolarPlane(SOUTH, -89.67, 129.78);
    const found = polarTileAt(SOUTH, 9, x, y)!;
    const back = polarTilePoint(SOUTH, found.index, found.u, found.v);
    expect(back.x).toBeCloseTo(x, 9);
    expect(back.y).toBeCloseTo(y, 9);
    expect(polarTileAt(SOUTH, 9, 200, 0)).toBeNull();
  });

  it('mesure la distance du pôle à une tuile, zéro pour celles qui le touchent', () => {
    expect(
      polarTileNearestKm(SOUTH, { level: 5, row: 1, column: 2 })
    ).toBeCloseTo(0, 9);
    expect(
      polarTileNearestKm(SOUTH, { level: 5, row: 0, column: 0 })
    ).toBeCloseTo(polarTileSpanKm(SOUTH, 5) * Math.SQRT2, 9);
  });

  it('bâtit une nappe tournée vers le ciel, sans trou au pôle', () => {
    for (const grid of [SOUTH, NORTH]) {
      const index = { level: 4, row: 0, column: 0 };
      const patch = buildTilePatch({
        bounds: { west: 0, east: 0, south: 0, north: 0 },
        radius: 1,
        segments: 4,
        at: (u, v) => {
          const p = polarTilePoint(grid, index, u, v);
          return fromPolarPlane(grid, p.x, p.y);
        },
      });
      expect(patch.indices).toHaveLength(4 * 4 * 2 * 3);
      const p = (i: number) =>
        [0, 1, 2].map((k) => patch.positions[patch.indices[i]! * 3 + k]!);
      const [a, b, c] = [p(0), p(1), p(2)] as [number[], number[], number[]];
      const u = b.map((v, k) => v - a[k]!) as [number, number, number];
      const w = c.map((v, k) => v - a[k]!) as [number, number, number];
      const outward =
        (u[1] * w[2] - u[2] * w[1]) * a[0]! +
        (u[2] * w[0] - u[0] * w[2]) * a[1]! +
        (u[0] * w[1] - u[1] * w[0]) * a[2]!;
      expect(outward).toBeGreaterThan(0);
      // Le coin bas droit de cette tuile est le pôle.
      const last = 4 * 5 + 4;
      expect(patch.positions[last * 3 + 1]).toBeCloseTo(
        grid.pole === 'south' ? -1 : 1,
        9
      );
    }
  });

  it('lit les hauteurs dans une fenêtre de la tuile, deux niveaux au-dessus', () => {
    const all = () => true;
    expect(
      heightWindow({ level: 11, row: 129, column: 130 }, 256, 64, 3, 9, all)
    ).toEqual({
      index: { level: 9, row: 32, column: 32 },
      segments: 64,
      x: 128,
      y: 64,
    });
    // La calotte entière tient dans une tuile de hauteurs.
    expect(
      heightWindow({ level: 4, row: 1, column: 0 }, 256, 64, 3, 9, all)
    ).toEqual({
      index: { level: 3, row: 0, column: 0 },
      segments: 128,
      x: 0,
      y: 128,
    });
    // Sans la plus fine, la suivante, avec moins de sommets.
    expect(
      heightWindow(
        { level: 11, row: 129, column: 130 },
        256,
        64,
        3,
        9,
        (index) => index.level < 9
      )
    ).toEqual({
      index: { level: 8, row: 16, column: 16 },
      segments: 32,
      x: 64,
      y: 32,
    });
  });
});

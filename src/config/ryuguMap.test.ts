import { describe, expect, it } from 'vitest';

import {
  composeRyugu,
  groundBlur,
  sampleAt,
  type GroundMap,
} from '../../scripts/compose-ryugu-map.mjs';

/** Une carte unie, avec les pixels donnés : [latitude, longitude, valeur]. */
function flat(
  value: number,
  north: number,
  south: number,
  spots: [number, number, number][] = []
): GroundMap {
  const step = 1;
  const width = 360;
  const height = north - south;
  const values = new Float32Array(width * height).fill(value);
  for (const [lat, lon, v] of spots)
    values[Math.floor(north - lat) * width + Math.floor(lon)] = v;
  return { width, height, step, west: 0, north, values };
}
const at = (map: { values: Float32Array }, lat: number, lon: number) =>
  map.values[Math.floor(90 - lat) * 360 + Math.floor(lon)]!;

describe('la carte de Ryugu', () => {
  const albedo = flat(0.04, 90, -90);

  it('un rocher de la mosaïque reste à sa place, et seulement là', () => {
    const mosaic = flat(0.02, 90, -90, [[40.5, 120.5, 0.03]]);
    const map = composeRyugu({ albedo, mosaic, fine: flat(NaN, 28, -30) }, 360);
    expect(at(map, 40.5, 120.5)).toBeGreaterThan(0.045);
    expect(at(map, 40.5, 239.5)).toBeCloseTo(0.04, 4);
    expect(at(map, -40.5, 120.5)).toBeCloseTo(0.04, 4);
  });

  it('la luminosité d’ensemble d’une photo ne passe pas dans la carte', () => {
    const map = composeRyugu(
      { albedo, mosaic: flat(0.2, 90, -90), fine: flat(0.01, 28, -30) },
      360
    );
    for (const lat of [80.5, 45.5, 0.5, -60.5])
      expect(at(map, lat, 10.5)).toBeCloseTo(0.04, 4);
  });

  it('près des pôles, le détail étiré des mosaïques ne passe pas', () => {
    const spots: [number, number, number][] = [
      [80.5, 50.5, 0.04],
      [-80.5, 50.5, 0.001],
    ];
    const map = composeRyugu(
      {
        albedo,
        mosaic: flat(0.02, 90, -90, spots),
        fine: flat(NaN, 28, -30),
      },
      360
    );
    expect(at(map, 80.5, 50.5)).toBeCloseTo(0.04, 4);
    expect(at(map, -80.5, 50.5)).toBeCloseTo(0.04, 4);
    expect(map.seen).toBeGreaterThan(0.85);
    expect(map.fine).toBe(0);
  });

  it('un trou n’assombrit pas ses voisins, et le tour du monde se referme', () => {
    const map = flat(0.02, 90, -90, [[0.5, 0.5, NaN]]);
    const { mean } = groundBlur(map, 3);
    expect(at({ values: mean }, 0.5, 359.5)).toBeCloseTo(0.02, 5);
    expect(sampleAt(map, map.values, 10, 360)).toBeCloseTo(0.02, 5);
    expect(sampleAt(map, map.values, 0.5, 0.5)).toBeNaN();
  });
});

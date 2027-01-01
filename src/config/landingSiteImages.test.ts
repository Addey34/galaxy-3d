import { describe, expect, it } from 'vitest';

import { SHADOW_RIM_DN } from '../../scripts/hirise-ortho.mjs';
import {
  fillEnclosedShadows,
  fillShadows,
  resampleFilledTile,
  resampleTile,
  sampleReader,
  sourceCoordinates,
  type RegionSource,
} from '../../scripts/pds-region.mjs';

/** LES IMAGES DES SITES D'ATTERRISSAGE : échantillons entiers, ombres codées comme des trous, projection polaire (lot 6). */
const label = (fields: Record<string, string | number>) => ({
  value: (key: string) => String(fields[key]),
  number: (key: string) => Number(fields[key]),
});

describe('échantillons entiers d’une étiquette PDS3', () => {
  const unsigned = sampleReader(
    label({
      SAMPLE_TYPE: 'LSB_UNSIGNED_INTEGER',
      SAMPLE_BITS: 16,
      SCALING_FACTOR: 0.5,
      OFFSET: -1,
      CORE_NULL: 0,
      CORE_LOW_REPR_SATURATION: 1,
      CORE_LOW_INSTR_SATURATION: 2,
      CORE_HIGH_REPR_SATURATION: 65535,
      CORE_HIGH_INSTR_SATURATION: 65534,
    })
  );
  const signed = sampleReader(
    label({
      SAMPLE_TYPE: 'LSB_INTEGER',
      SAMPLE_BITS: 16,
      SCALING_FACTOR: 1,
      OFFSET: 0,
      CORE_NULL: -32768,
      CORE_LOW_REPR_SATURATION: -32767,
      CORE_LOW_INSTR_SATURATION: -32766,
      CORE_HIGH_REPR_SATURATION: -32764,
      CORE_HIGH_INSTR_SATURATION: -32765,
    })
  );
  const u16 = (v: number) => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(v);
    return b;
  };
  const i16 = (v: number) => {
    const b = Buffer.alloc(2);
    b.writeInt16LE(v);
    return b;
  };

  it('échelle et décalage appliqués, « sans donnée » en NaN', () => {
    expect(unsigned.read(u16(101), 0)).toBeCloseTo(49.5);
    expect(unsigned.read(u16(0), 0)).toBeNaN();
    expect(signed.read(i16(557), 0)).toBe(557);
    expect(signed.read(i16(-32768), 0)).toBeNaN();
  });

  it('une saturation est une ombre ou un éclat, pas un trou', () => {
    expect(unsigned.read(u16(1), 0)).toBeCloseTo(3 * 0.5 - 1);
    expect(unsigned.read(u16(65535), 0)).toBeCloseTo(65533 * 0.5 - 1);
    expect(signed.read(i16(-32764), 0)).toBe(32767);
    expect(signed.read(i16(-32767), 0)).toBe(-32763);
  });

  it('un type inconnu est refusé', () => {
    expect(() =>
      sampleReader(label({ SAMPLE_TYPE: 'VAX_REAL', SAMPLE_BITS: 32 }))
    ).toThrow(/non prévu/);
  });
});

it('une ombre courte est rendue, un trou long ou au bord reste un trou', () => {
  const width = 80;
  const row = Float32Array.from({ length: width }, (_, x) =>
    x < 2 || (x >= 10 && x < 14) || (x >= 30 && x < 70) ? NaN : 9
  );
  fillShadows(row, width, 0);
  expect([...row.slice(10, 14)]).toEqual([0, 0, 0, 0]);
  expect(row[0]).toBeNaN();
  expect(row[50]).toBeNaN();
});

it('un trou entouré d’image devient une ombre, un trou ouvert sur le bord reste un trou', () => {
  const width = 9;
  const data = Float32Array.from({ length: width * 9 }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    if (x >= 3 && x <= 4 && y >= 3 && y <= 5) return NaN;
    if (x >= 7 && y === 7) return NaN;
    return x === 2 ? 1 : 10;
  });
  const { filled, rims } = fillEnclosedShadows(data, width);
  expect([filled, rims.length]).toEqual([6, 1]);
  expect(data[4 * width + 3]).toBe(1);
  expect(data[7 * width + 7]).toBeNaN();
  expect(data[7 * width + 8]).toBeNaN();
});

it('un trou à bord clair est une vraie absence d’image, pas une ombre', () => {
  const width = 8;
  const around = (value: number, side: number) =>
    Float32Array.from({ length: width * width }, (_, i) =>
      (i % width) - 1 < side &&
      i % width > 0 &&
      Math.floor(i / width) - 1 < side &&
      i >= width
        ? NaN
        : value
    );
  const fill = (value: number, side: number) =>
    fillEnclosedShadows(around(value, side), width, SHADOW_RIM_DN).filled;
  expect(fill(4, 5)).toBe(25);
  expect(fill(90, 5)).toBe(0);
  // L'ombre d'une pierre : trop petite pour avoir un bord sombre.
  expect(fill(90, 3)).toBe(9);
});

describe('projection stéréographique polaire', () => {
  const src = (pole: 1 | -1) => ({
    polar: {
      radiusM: 1_737_400,
      scale: 1,
      pole,
      lon0: 0,
      originX: 0,
      originY: 0,
      scaleM: 1,
    },
  });
  // Un degré du pôle : rho = 2 R tan(0,5°). La longitude 0 est vers le haut au sud, vers le bas au nord ; l'est est toujours à droite.
  const rho = 2 * 1_737_400 * Math.tan(Math.PI / 360);
  it.each([
    [-1, -89, -rho],
    [1, 89, rho],
  ] as const)('pôle %i', (pole, lat, down) => {
    const zero = sourceCoordinates(src(pole), lat, 0);
    expect(zero.x).toBeCloseTo(0, 3);
    expect(zero.y).toBeCloseTo(down, 3);
    const east = sourceCoordinates(src(pole), lat, 90);
    expect(east.x).toBeCloseTo(rho, 3);
    expect(east.y).toBeCloseTo(0, 3);
  });
});

describe('une tuile à cheval sur le bord de l’image', () => {
  // Une image de 40 x 40 pixels à un pixel par degré, valeur 100, dont le quart nord-ouest manque.
  const size = 40;
  const data = Float32Array.from({ length: size * size }, (_, i) =>
    i % size < 20 && i < 20 * size ? NaN : 100
  );
  const image = {
    width: size,
    height: size,
    lonWest: 5,
    latTop: 40,
    pixelsPerDegree: 1,
    pixelsPerDegreeLon: 1,
    data,
  } as unknown as RegionSource;
  const base = (_lat: number, _lon: number, out: number[]) => {
    out[0] = 200;
    out[1] = 30;
    out[2] = 7;
  };

  it('l’image là où elle existe, la carte générale ailleurs, et la part est dite', () => {
    // Niveau 2 : la tuile couvre 0 à 45 degrés est, 0 à 45 degrés nord.
    const tile = resampleFilledTile(image, 2, 1, 4, 64, 1, base)!;
    const pixel = (lat: number, lon: number) => {
      const at =
        (Math.floor(((45 - lat) / 45) * 64) * 64 +
          Math.floor((lon / 45) * 64)) *
        3;
      return [...tile.data.subarray(at, at + 3)];
    };
    expect(pixel(10, 30)).toEqual([100, 100, 100]);
    expect(pixel(30, 12)).toEqual([200, 30, 7]);
    expect(pixel(43, 30)).toEqual([200, 30, 7]);
    expect(tile.share).toBeGreaterThan(0.5);
    expect(tile.share).toBeLessThan(0.65);
    expect(resampleTile(image, 2, 1, 4, 64, 1)).toBeNull();
  });

  it('une tuile sans rien de l’image n’est pas écrite', () => {
    expect(resampleFilledTile(image, 2, 3, 4, 64, 1, base)).toBeNull();
  });
});

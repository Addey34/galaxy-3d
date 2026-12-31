import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { readByteOrtho } from '../../scripts/byte-ortho.mjs';
import {
  REGIONAL_TILESETS,
  SURFACE_TILESETS,
  SURFACE_VARIANTS,
} from './surfaceTilesets';

/**
 * LES IMAGES PLACÉES EN 8 BITS (lot 21), SUR DES FICHIERS SYNTHÉTIQUES : la place lue dans les balises, en degrés (MESSENGER) comme en
 * mètres autour de 180° (radar de Titan), l'absence de donnée, la fenêtre, et les refus.
 */
type Entry = [tag: number, type: 3 | 4 | 12, values: number[]];

function tiff(width: number, pixels: Uint8Array, extra: Entry[]): string {
  const height = pixels.length / width;
  const strips = Array.from({ length: height }, (_, y) => 8 + y * width);
  const entries: Entry[] = [
    [256, 4, [width]],
    [257, 4, [height]],
    [258, 3, [8]],
    [259, 3, [1]],
    [273, 4, strips],
    [277, 3, [1]],
    [278, 4, [1]],
    ...extra,
  ].sort((a, b) => (a[0] as number) - (b[0] as number)) as Entry[];
  const SIZE = { 3: 2, 4: 4, 12: 8 };
  const at = 8 + pixels.length;
  const directory = Buffer.alloc(2 + entries.length * 12 + 4);
  const tail: Buffer[] = [];
  let cursor = at + directory.length;
  directory.writeUInt16LE(entries.length, 0);
  entries.forEach(([tag, type, values], i) => {
    const bytes = Buffer.alloc(values.length * SIZE[type]);
    values.forEach((v, k) => {
      if (type === 3) bytes.writeUInt16LE(v, k * 2);
      else if (type === 4) bytes.writeUInt32LE(v, k * 4);
      else bytes.writeDoubleLE(v, k * 8);
    });
    const o = 2 + i * 12;
    directory.writeUInt16LE(tag, o);
    directory.writeUInt16LE(type, o + 2);
    directory.writeUInt32LE(values.length, o + 4);
    if (bytes.length <= 4) bytes.copy(directory, o + 8);
    else {
      directory.writeUInt32LE(cursor, o + 8);
      tail.push(bytes);
      cursor += bytes.length;
    }
  });
  const head = Buffer.alloc(8);
  head.write('II', 0, 'latin1');
  head.writeUInt16LE(42, 2);
  head.writeUInt32LE(at, 4);
  const file = join(mkdtempSync(join(tmpdir(), 'byte-ortho-')), 'x.tif');
  writeFileSync(
    file,
    Buffer.concat([head, Buffer.from(pixels), directory, ...tail])
  );
  return file;
}

const RADIUS = 2_575_000;
const PER_DEGREE = (RADIUS * Math.PI) / 180;
const degrees = (step: number, west: number, north: number): Entry[] => [
  [33550, 12, [step, step, 0]],
  [33922, 12, [0, 0, 0, west, north, 0]],
  [
    34735,
    3,
    [
      1, 1, 0, 4, 1024, 0, 1, 2, 1025, 0, 1, 1, 2057, 34736, 1, 0, 2058, 34736,
    ].concat([1, 1]),
  ],
  [34736, 12, [RADIUS, RADIUS]],
];
/** Mètres, équirectangulaire centrée sur 180° : la colonne 0 est à 0° Est. */
const metres = (step: number, projection = 17): Entry[] => [
  [33550, 12, [step * PER_DEGREE, step * PER_DEGREE, 0]],
  [33922, 12, [0, 0, 0, -180 * PER_DEGREE, 90 * PER_DEGREE, 0]],
  [
    34735,
    3,
    [1, 1, 0, 6, 1024, 0, 1, 1, 1025, 0, 1, 1, 2057, 34736, 1, 0]
      .concat([2058, 34736, 1, 1, 3075, 0, 1, projection])
      .concat([3088, 34736, 1, 2]),
  ],
  [34736, 12, [RADIUS, RADIUS, 180]],
];

describe('images placées en 8 bits', () => {
  it('en degrés : le centre du premier pixel, le zéro absent, la droite de ton', async () => {
    const file = tiff(4, Uint8Array.from([0, 10, 20, 30, 40, 50, 60, 70]), [
      ...degrees(0.5, -10, 5),
    ]);
    const s = await readByteOrtho(file, { stretch: { offset: 1, slope: 2 } });
    expect([s.width, s.height, s.pixelsPerDegree]).toEqual([4, 2, 2]);
    expect(s.lonWest).toBeCloseTo(-9.75, 9);
    expect(s.latTop).toBeCloseTo(4.75, 9);
    expect(s.data[0]).toBeNaN();
    expect([...s.data.slice(1, 4)]).toEqual([21, 41, 61]);
  });

  it('en mètres centré sur 180° : une fenêtre à l’ouest prend la seconde moitié du fichier', async () => {
    // 10° par pixel : 36 x 18, chaque pixel vaut 1 + sa colonne.
    const pixels = Uint8Array.from({ length: 36 * 18 }, (_, i) => 1 + (i % 36));
    const file = tiff(36, pixels, metres(10));
    const west = await readByteOrtho(file, {
      window: { west: -100, east: -70, south: 0, north: 20 },
    });
    expect(west.lonWest).toBeCloseTo(-95, 6);
    // −95° est 265° Est : colonne 26, valeur 27.
    expect(west.data[0]).toBe(27);
    const east = await readByteOrtho(file, {
      window: { west: 0, east: 30, south: 0, north: 20 },
    });
    expect(east.lonWest).toBeCloseTo(5, 6);
    expect(east.data[0]).toBe(1);
  });

  it('refuse une autre projection', async () => {
    const file = tiff(36, new Uint8Array(36 * 18).fill(9), metres(10, 15));
    await expect(readByteOrtho(file)).rejects.toThrow('équirectangulaire');
  });
});

describe('les mondes vus de plus près (lot 21)', () => {
  it('Titan : la caméra d’office, les fausses couleurs au choix, le radar par-dessus sur sept lieux', () => {
    const base = SURFACE_TILESETS.get('titan')!;
    expect(base.id).toBe('titan-cassini-iss-702m');
    expect(base.optIn).toBeUndefined();
    const colours = SURFACE_VARIANTS.get('titan')!.get('false-colour')!;
    expect(colours.map((t) => t.optIn)).toEqual([true]);
    const radar = REGIONAL_TILESETS.get('titan')!;
    expect(radar.length).toBeGreaterThan(0);
    for (const { tileset } of radar) {
      expect(tileset.instrument).toContain('RADAR');
      expect(tileset.minLevel, tileset.id).toBe(base.maxLevel + 1);
    }
  });

  it('Mercure : chaque ortho-image est plus fine que la carte générale', () => {
    const base = SURFACE_TILESETS.get('mercury')!;
    const fine = REGIONAL_TILESETS.get('mercury')!;
    expect(fine.length).toBeGreaterThan(0);
    for (const { tileset } of fine)
      expect(
        tileset.publishedPixelsPerDegree / base.publishedPixelsPerDegree,
        tileset.id
      ).toBeGreaterThan(3);
  });
});

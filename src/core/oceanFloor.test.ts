import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  between,
  depthAt,
  levelCode,
  OCEAN_PLACES,
  OCEAN_VIEWS,
  shareAt,
  towers,
  type OceanFloorFile,
} from './oceanFloor';

const DATA = 'public/assets/ocean-floor';
const FILE = JSON.parse(
  readFileSync(`${DATA}/index.json`, 'utf8')
) as OceanFloorFile;
let codes: Uint8Array;
beforeAll(async () => {
  codes = new Uint8Array(
    await sharp(`${DATA}/depth.webp`, { limitInputPixels: false })
      .extractChannel(0)
      .raw()
      .toBuffer()
  );
});
const depth = (lat: number, lon: number): number | null =>
  depthAt(FILE, codes, lat, lon);

describe('les océans vidés', () => {
  it('la mer est profonde où on le sait, et les terres sont des terres', () => {
    expect(depth(50.2, -0.5)!).toBeLessThan(100);
    expect(depth(11.37, 142.59)!).toBeGreaterThan(9500);
    expect(depth(30, -60)!).toBeGreaterThan(4500);
    expect(depth(48.86, 2.35)).toBeNull();
    expect(depth(-85, 0)).toBeNull();
    // La Caspienne ne communique pas avec l'océan : on ne la vide pas.
    expect(depth(42, 51)).toBeNull();
    expect(depth(0, 180)).toBe(depth(0, -180));
  });

  it('les paliers que la NASA décrit : plateaux à 140 m, dorsales vers 2 500 m, fosses seules à 6 000 m', () => {
    expect(depth(54, 4)!).toBeLessThan(140);
    const crest = Array.from({ length: 96 }, (_, k) =>
      depth(30, -46 + k / 12)!
    );
    expect(Math.min(...crest)).toBeGreaterThan(1000);
    expect(Math.min(...crest)).toBeLessThan(3000);
    expect(shareAt(FILE, FILE.dry, 6000)).toBeGreaterThan(97);
    expect(shareAt(FILE, FILE.left, 6000)).toBeLessThan(1);
    expect(FILE.left[0]).toBe(100);
  });

  it('chaque vue nomme un endroit à sec au niveau où elle baisse la mer, sauf la fosse, qui garde son eau', () => {
    expect(OCEAN_PLACES.map(({ id }) => id)).toEqual([...OCEAN_VIEWS]);
    for (const { id, named, metres } of OCEAN_PLACES) {
      if (!named) continue;
      const here = depth(...named);
      if (id === 'mariana') expect(here!).toBeGreaterThan(metres);
      else if (here !== null) expect(here).toBeLessThan(metres);
    }
  });

  it('le code d’un niveau sépare ce qui est à sec de ce qui ne l’est pas', () => {
    expect(levelCode(FILE, 0)).toBe(0);
    const code = codes[Math.round(60 * 12) * FILE.columns + 120 * 12]!;
    const here = ((code - 1) / 254) ** 2 * FILE.scaleM;
    expect(levelCode(FILE, here)).toBeCloseTo(code, 6);
    expect(levelCode(FILE, 20_000)).toBe(255);
  });

  it('l’eau descend lentement sur les hauts-fonds, et arrive où l’on a dit', () => {
    expect(between(0, 10_000, 0.1)).toBeCloseTo(100, 6);
    expect(between(0, 10_000, 1)).toBeCloseTo(10_000, 6);
    expect(between(3000, 0, 2)).toBeCloseTo(0, 6);
    expect(towers(4200)).toBe(13);
  });
});

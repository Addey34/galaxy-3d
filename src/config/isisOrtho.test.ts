import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { readIsisOrtho } from '../../scripts/isis-ortho.mjs';
import { resampleTile } from '../../scripts/pds-region.mjs';

/**
 * LES MOSAÏQUES D'EUROPE DE L'USGS, SUR DES FICHIERS SYNTHÉTIQUES : la place (l'étiquette ISIS), l'absence de donnée, la droite de ton, la
 * fenêtre près de 180° et l'image fine posée sur la grossière. Les vraies images pèsent 273 Mo et ne sont pas dans le dépôt.
 */
const SCALE = 1000;
const RADIUS = 1_560_800;
const PPD = (RADIUS * Math.PI) / 180 / SCALE;

/** TIFF flottant minimal : une bande, sans compression, petit-boutiste. */
function tiff(width: number, height: number, values: Float32Array): Buffer {
  const tags: [number, number, number][] = [
    [256, 4, width],
    [257, 4, height],
    [258, 3, 32],
    [259, 3, 1],
    [262, 3, 1],
    [273, 4, 8],
    [277, 3, 1],
    [278, 4, height],
    [279, 4, values.byteLength],
    [339, 3, 3],
  ];
  const head = Buffer.alloc(8);
  head.write('II', 0, 'latin1');
  head.writeUInt16LE(42, 2);
  head.writeUInt32LE(8 + values.byteLength, 4);
  const directory = Buffer.alloc(2 + tags.length * 12 + 4);
  directory.writeUInt16LE(tags.length, 0);
  tags.forEach(([tag, type, value], i) => {
    const at = 2 + i * 12;
    directory.writeUInt16LE(tag, at);
    directory.writeUInt16LE(type, at + 2);
    directory.writeUInt32LE(1, at + 4);
    if (type === 3) directory.writeUInt16LE(value, at + 8);
    else directory.writeUInt32LE(value, at + 8);
  });
  return Buffer.concat([
    head,
    Buffer.from(values.buffer, values.byteOffset, values.byteLength),
    directory,
  ]);
}

/** Une mosaïque dont le coin nord-ouest est à (lat, lon) ; `value(ligne, colonne)`. */
function mosaic(
  width: number,
  height: number,
  north: number,
  west: number,
  value: (row: number, column: number) => number,
  edit: (label: string) => string = (label) => label
): [string, string] {
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) values[y * width + x] = value(y, x);
  const label = `
      Samples = ${width}
      Lines   = ${height}
    ProjectionName     = Equirectangular
    CenterLongitude    = 180.0
    EquatorialRadius   = ${RADIUS} <meters>
    PolarRadius        = ${RADIUS} <meters>
    LatitudeType       = Planetocentric
    LongitudeDirection = PositiveEast
    CenterLatitude     = 0.0
    MinimumLatitude    = ${north - height / PPD}
    MaximumLatitude    = ${north}
    MinimumLongitude   = ${west}
    MaximumLongitude   = ${west + width / PPD}
    UpperLeftCornerX   = ${(west - 180) * PPD * SCALE} <meters>
    UpperLeftCornerY   = ${north * PPD * SCALE} <meters>
    PixelResolution    = ${SCALE} <meters/pixel>
`;
  const directory = mkdtempSync(join(tmpdir(), 'isis-'));
  const files: [string, string] = [
    join(directory, 'image.tif'),
    join(directory, 'image.lbl'),
  ];
  writeFileSync(files[0], tiff(width, height, values));
  writeFileSync(files[1], edit(label));
  return files;
}

describe('mosaïque contrôlée de l’USGS (étiquette ISIS)', () => {
  it('place le premier pixel au coin nord-ouest de l’étiquette, longitudes ramenées entre −180 et 180', async () => {
    const src = await readIsisOrtho(
      ...mosaic(40, 30, 10, 200, (y, x) => 0.1 + y * 0.01 + x * 0.001)
    );
    expect(src.latTop).toBeCloseTo(10 - 0.5 / PPD, 9);
    expect(src.lonWest).toBeCloseTo(-160 + 0.5 / PPD, 9);
    expect(src.data[2 * 40 + 3]).toBeCloseTo(0.123, 5);
  });

  it('refuse une étiquette dont les emprises contredisent le coin de plus de deux pixels', async () => {
    const files = mosaic(
      40,
      30,
      10,
      100,
      () => 0.5,
      (label) =>
        label.replace(/UpperLeftCornerX\s+= (-?[\d.]+)/, (_m, x) => {
          return `UpperLeftCornerX = ${Number(x) + 3 * SCALE}`;
        })
    );
    await expect(readIsisOrtho(...files)).rejects.toThrow(/pixels d'écart/);
  });

  it('un zéro et le grand négatif sont des absences, et la droite de ton n’en fait pas des noirs', async () => {
    const files = mosaic(4, 1, 1, 100, (_y, x) => [0, -3.4e38, 0.5, 0.01][x]!);
    const { data } = await readIsisOrtho(...files, {
      stretch: { offset: -100, slope: 400 },
    });
    expect(data[0]).toBeNaN();
    expect(data[1]).toBeNaN();
    expect(data[2]).toBeCloseTo(100, 4);
    // Une ombre passée sous zéro reste une donnée : le niveau 1, pas un trou.
    expect(data[3]).toBe(1);
  });

  it('une image qui passe 180° se coupe à la fenêtre demandée', async () => {
    const files = mosaic(120, 20, 5, 178, (_y, x) => x + 1);
    const src = await readIsisOrtho(...files, {
      window: { west: 170, east: 179.995, south: -90, north: 90 },
    });
    const east = src.lonWest + (src.width - 1) / src.pixelsPerDegree;
    expect(src.lonWest).toBeCloseTo(178 + 0.5 / PPD, 6);
    expect(east).toBeLessThanOrEqual(179.995);
    expect(east).toBeGreaterThan(179.995 - 1.01 / PPD);
  });

  it('l’image incrustée passe devant celle qui l’entoure, et seulement là où elle a une donnée', async () => {
    const wide = await readIsisOrtho(...mosaic(200, 200, 5, 100, () => 50));
    const inset = await readIsisOrtho(
      ...mosaic(40, 40, 3, 102, (_y, x) => (x < 20 ? 200 : 0))
    );
    // Niveau 7 : la tuile (1,40625°) qui contient l'image incrustée, de 102 à 103,47° Est.
    const level = 7;
    const deg = 180 / 2 ** level;
    const row = Math.floor((90 - 2.5) / deg);
    const column = Math.floor((102.3 + 180) / deg);
    const tile = resampleTile(
      { ...wide, inset },
      level,
      row,
      column,
      256,
      1
    ) as Uint8Array;
    const at = (lat: number, lon: number) =>
      tile[
        Math.floor(((90 - row * deg - lat) / deg) * 256) * 256 +
          Math.floor(((lon + 180 - column * deg) / deg) * 256)
      ];
    expect(at(2.5, 102.3)).toBe(200);
    expect(at(2.5, 102.3 + 0.75)).toBe(50);
  });
});

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import {
  MARGIN_PX,
  MARS_EQUATORIAL_RADIUS_M,
  readCtxWindow,
  readZipEntries,
} from '../../scripts/ctx-zip.mjs';
import { polygonTouchesRect, readDbf } from '../../scripts/ctx-seam-images.mjs';
import { expectedFiches } from '../../scripts/generate-regional-fiches.mjs';
import {
  normalizeLongitude,
  readRegionSource,
} from '../../scripts/pds-region.mjs';

/**
 * LES SOURCES DES RÉGIONS (GAL-REGIONAL-EXPLORATION-001) : lecture d'un quad CTX dans son ZIP sans
 * l'extraire, fenêtre d'un produit PDS3, longitudes 0 à 360, carte des raccords, et la fiche
 * générée confrontée à la fiche livrée. Chaque source est SYNTHÉTIQUE (chaque valeur encode sa
 * position) : une lecture transposée, décalée d'un pixel ou prise au mauvais bord rougit ici.
 */
const ROOT = resolve(import.meta.dirname, '../..');

// ---------------------------------------------------------------- un quad CTX synthétique
const QUAD = 'E076_N16';
const SIZE = 64; // pixels par côté : 4° / 64 = 1/16° par pixel
const METRES_PER_DEGREE = (MARS_EQUATORIAL_RADIUS_M * Math.PI) / 180;
const SCALE = (4 * METRES_PER_DEGREE) / SIZE;
/** Valeur du pixel (ligne, colonne) : jamais 0 (réservé au « sans donnée »), lisible et injective sur 64 x 64. */
const valueAt = (row: number, column: number) =>
  1 + ((row * 5 + column * 3) % 250);

function tiff(quadWest: number, quadSouth: number, radius: number): Buffer {
  const f64 = (...v: number[]) => {
    const b = Buffer.alloc(8 * v.length);
    v.forEach((x, i) => b.writeDoubleLE(x, 8 * i));
    return b;
  };
  const IFD_AT = 8;
  const count = 11;
  const ifdLength = 2 + 12 * count + 4;
  // Données hors ligne, après l'IFD.
  let cursor = IFD_AT + ifdLength;
  const outOfLine: Buffer[] = [];
  const place = (b: Buffer) => {
    const at = cursor;
    outOfLine.push(b);
    cursor += b.length;
    return at;
  };
  const stripTable = Buffer.alloc(4 * SIZE);
  const stripTableAt = place(stripTable);
  const scaleAt = place(f64(SCALE, SCALE, 0));
  const tieAt = place(
    f64(
      0,
      0,
      0,
      quadWest * METRES_PER_DEGREE,
      (quadSouth + 4) * METRES_PER_DEGREE,
      0
    )
  );
  const geoAt = place(f64(0, 0, 0, 0, 0, radius, radius));
  const pixelsAt = cursor;
  for (let row = 0; row < SIZE; row += 1)
    stripTable.writeUInt32LE(pixelsAt + row * SIZE, 4 * row);
  const ifd = Buffer.alloc(ifdLength);
  ifd.writeUInt16LE(count, 0);
  const put = (
    k: number,
    tag: number,
    type: number,
    n: number,
    value: number
  ) => {
    const at = 2 + 12 * k;
    ifd.writeUInt16LE(tag, at);
    ifd.writeUInt16LE(type, at + 2);
    ifd.writeUInt32LE(n, at + 4);
    if (type === 3) ifd.writeUInt16LE(value, at + 8);
    else ifd.writeUInt32LE(value, at + 8);
  };
  put(0, 256, 4, 1, SIZE);
  put(1, 257, 4, 1, SIZE);
  put(2, 258, 3, 1, 8);
  put(3, 259, 3, 1, 1);
  put(4, 273, 4, SIZE, stripTableAt);
  put(5, 277, 3, 1, 1);
  put(6, 278, 4, 1, 1);
  put(7, 33550, 12, 3, scaleAt);
  put(8, 33922, 12, 6, tieAt);
  put(9, 34736, 12, 7, geoAt);
  put(10, 42113, 2, 2, 0);
  // Deux octets tiennent dans la case de la balise : la valeur est écrite en place, pas par adresse.
  ifd.write('0' + String.fromCharCode(0), 2 + 12 * 10 + 8, 'latin1');
  const header = Buffer.alloc(8);
  header.write('II', 0, 'latin1');
  header.writeUInt16LE(42, 2);
  header.writeUInt32LE(IFD_AT, 4);
  const pixels = Buffer.alloc(SIZE * SIZE);
  for (let row = 0; row < SIZE; row += 1)
    for (let column = 0; column < SIZE; column += 1)
      pixels[row * SIZE + column] = valueAt(row, column);
  // Un trou « sans donnée » (0) au pixel (43, 30).
  pixels[43 * SIZE + 30] = 0;
  return Buffer.concat([header, ifd, ...outOfLine, pixels]);
}

/** Un ZIP à une entrée deflate, avec répertoire central et fin de répertoire (sans ZIP64). */
function zipOf(entryName: string, content: Buffer): string {
  const body = deflateRawSync(content);
  const name = Buffer.from(entryName, 'utf8');
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42); // l'entrée est au début du fichier
  const localPart = Buffer.concat([local, name, body]);
  const centralPart = Buffer.concat([central, name]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralPart.length, 12);
  end.writeUInt32LE(localPart.length, 16);
  const file = join(mkdtempSync(join(tmpdir(), 'ctx-')), 'quad.zip');
  writeFileSync(file, Buffer.concat([localPart, centralPart, end]));
  return file;
}

describe('quad CTX lu dans son ZIP, sans extraction', () => {
  const file = zipOf(
    `MurrayLab_GlobalCTXMosaic_V01_${QUAD}_Mosaic.tif`,
    tiff(76, 16, MARS_EQUATORIAL_RADIUS_M)
  );
  // 4° / 64 px : un pixel = 1/16°. Fenêtre de 1° x 0,5° au milieu du quad.
  const window = { west: 77, east: 78, south: 17, north: 17.5 };

  it('le répertoire central donne le début des données de chaque entrée', () => {
    const entries = readZipEntries(file);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.method).toBe(8);
    expect(entries[0]!.name).toContain(`${QUAD}_Mosaic.tif`);
  });

  it('chaque pixel de la fenêtre porte la valeur de SON pixel de la source (ni transposé, ni décalé)', async () => {
    const src = await readCtxWindow(file, { quad: QUAD, window });
    // Fenêtre : 16 colonnes x 8 lignes, plus MARGIN_PX de chaque côté.
    expect(src.width).toBe(16 + 2 * MARGIN_PX);
    expect(src.height).toBe(8 + 2 * MARGIN_PX);
    // Colonne 16 = 77°E ; ligne 8 = 17,5°N (le nord est la ligne 0, à 20°N).
    expect(src.firstColumn).toBe(16 - MARGIN_PX);
    expect(src.firstRow).toBe(Math.round((20 - 17.5) * 16) - MARGIN_PX);
    for (let r = 0; r < src.height; r += 1)
      for (let c = 0; c < src.width; c += 1) {
        const row = src.firstRow + r;
        const column = src.firstColumn + c;
        const got = src.data[r * src.width + c]!;
        if (row === 43 && column === 30) expect(Number.isNaN(got)).toBe(true);
        else
          expect(got, `ligne ${row}, colonne ${column}`).toBe(
            valueAt(row, column)
          );
      }
    // Le centre du pixel (0, 0) de la fenêtre lue.
    expect(src.lonWest).toBeCloseTo(76 + (src.firstColumn + 0.5) / 16, 9);
    expect(src.latTop).toBeCloseTo(20 - (src.firstRow + 0.5) / 16, 9);
    expect(src.pixelsPerDegree).toBeCloseTo(16, 9);
    // Le « sans donnée » est compté, pas confondu avec une valeur.
    expect(src.nullSamples).toBe(1);
    expect(src.validSamples).toBe(src.width * src.height - 1);
  });

  it('un aperçu décimé garde un échantillon sur N, aux mêmes positions', async () => {
    const src = await readCtxWindow(file, { quad: QUAD, window, stride: 2 });
    expect(src.pixelsPerDegree).toBeCloseTo(8, 9);
    for (let r = 0; r < src.height; r += 1)
      for (let c = 0; c < src.width; c += 1) {
        const row = src.firstRow + 2 * r;
        const column = src.firstColumn + 2 * c;
        const got = src.data[r * src.width + c]!;
        if (!Number.isNaN(got)) expect(got).toBe(valueAt(row, column));
      }
  });

  it('la marge est bornée au quad : une fenêtre au coin nord-ouest ne sort pas du tableau', async () => {
    const corner = { west: 76, east: 76.5, south: 19.5, north: 20 };
    const src = await readCtxWindow(file, { quad: QUAD, window: corner });
    expect(src.firstRow).toBe(0);
    expect(src.firstColumn).toBe(0);
    expect(src.data[0]).toBe(valueAt(0, 0));
  });

  it('refuse une fenêtre hors du quad', async () => {
    await expect(
      readCtxWindow(file, {
        quad: QUAD,
        window: { west: 90, east: 91, south: 17, north: 18 },
      })
    ).rejects.toThrow(/hors du quad/);
  });

  it('refuse un quad dont la géométrie ne cadre pas avec son NOM (un autre coin, au pixel près)', async () => {
    const lying = zipOf(
      'MurrayLab_GlobalCTXMosaic_V01_E080_N16_Mosaic.tif',
      tiff(76, 16, MARS_EQUATORIAL_RADIUS_M)
    );
    await expect(
      readCtxWindow(lying, {
        quad: 'E080_N16',
        window: { west: 81, east: 82, south: 17, north: 18 },
      })
    ).rejects.toThrow(/bord (west|east)/);
  });

  it('refuse un autre rayon que celui de Mars (un autre corps ou une autre sphère)', async () => {
    const moon = zipOf(
      `MurrayLab_GlobalCTXMosaic_V01_${QUAD}_Mosaic.tif`,
      tiff(76, 16, 1_737_400)
    );
    await expect(readCtxWindow(moon, { quad: QUAD, window })).rejects.toThrow(
      /rayon/
    );
  });
});

// ---------------------------------------------------------------- une fenêtre dans un produit PDS3
function pds3(width: number, height: number, lonWest: number): string {
  const res = 6064.6700848299;
  const cos = Math.cos((0.7 * Math.PI) / 180);
  const latTop = 0.91441015314822;
  const recordBytes = 4 * width;
  const labelRecords = Math.ceil(2048 / recordBytes);
  // Les longitudes de l'étiquette sont en 0 à 360 pour un site à l'ouest de Greenwich (Apollo 12 : 336,8).
  const west360 = lonWest < 0 ? lonWest + 360 : lonWest;
  const centerLon = west360 < 180 ? 23.0 : 336.0;
  const label = `PDS_VERSION_ID = PDS3
RECORD_TYPE = FIXED_LENGTH
RECORD_BYTES = ${recordBytes}
LABEL_RECORDS = ${labelRecords}
^IMAGE = ${labelRecords + 1}
PRODUCT_ID = ESSAI_5M
PRODUCT_VERSION_ID = "v0"
PRODUCT_CREATION_TIME = 2020-01-01T00:00:00
OBJECT = IMAGE_MAP_PROJECTION
  MAP_PROJECTION_TYPE = EQUIRECTANGULAR
  PROJECTION_LATITUDE_TYPE = PLANETOCENTRIC
  A_AXIS_RADIUS = 1737.4 <KM>
  B_AXIS_RADIUS = 1737.4 <KM>
  C_AXIS_RADIUS = 1737.4 <KM>
  POSITIVE_LONGITUDE_DIRECTION = EAST
  CENTER_LATITUDE = 0.7 <DEG>
  CENTER_LONGITUDE = ${centerLon} <DEG>
  MAP_RESOLUTION = ${res} <PIX/DEG>
  MAXIMUM_LATITUDE = ${latTop}
  MINIMUM_LATITUDE = ${latTop - (height - 1) / res}
  WESTERNMOST_LONGITUDE = ${west360}
  EASTERNMOST_LONGITUDE = ${west360 + (width - 1) / (res * cos)}
  LINE_PROJECTION_OFFSET = ${latTop * res}
  SAMPLE_PROJECTION_OFFSET = ${-(west360 - centerLon) * res * cos}
END_OBJECT = IMAGE_MAP_PROJECTION
OBJECT = IMAGE
  LINES = ${height}
  LINE_SAMPLES = ${width}
  SAMPLE_TYPE = PC_REAL
  SAMPLE_BITS = 32
  BANDS = 1
END_OBJECT = IMAGE
END
`;
  const header = Buffer.alloc(labelRecords * recordBytes, 0x20);
  header.write(label.replace(/\n/g, '\r\n'), 0, 'latin1');
  const body = Buffer.alloc(width * height * 4);
  for (let line = 0; line < height; line += 1)
    for (let sample = 0; sample < width; sample += 1)
      body.writeFloatLE(
        0.001 * (line + sample / 1000),
        (line * width + sample) * 4
      );
  const file = join(mkdtempSync(join(tmpdir(), 'pds-')), 'essai.IMG');
  writeFileSync(file, Buffer.concat([header, body]));
  return file;
}

describe('fenêtre d’un produit PDS3 (Apollo 12 à 17)', () => {
  const SOURCE = { productId: 'ESSAI_5M', productVersion: 'v0' };

  it('normalise une longitude de 0 à 360 vers -180 à 180', () => {
    expect(normalizeLongitude(336.8)).toBeCloseTo(-23.2, 9);
    expect(normalizeLongitude(23.4)).toBe(23.4);
    expect(normalizeLongitude(180)).toBe(180);
    expect(normalizeLongitude(359.9)).toBeCloseTo(-0.1, 9);
  });

  it('un produit à l’ouest de Greenwich rend des longitudes négatives', () => {
    const full = readRegionSource(pds3(40, 120, -23.5), SOURCE);
    expect(full.lonWest).toBeCloseTo(-23.5, 4);
  });

  it('une fenêtre garde les pixels dont le centre y est, et décale le coin comme il faut', () => {
    const file = pds3(40, 120, 23.4);
    const full = readRegionSource(file, SOURCE);
    // Fenêtre : 10 colonnes (de la 12e) x 30 lignes (de la 40e) de la source.
    const west = full.lonWest + 11.9 / full.pixelsPerDegreeLon;
    const east = full.lonWest + 21.1 / full.pixelsPerDegreeLon;
    const north = full.latTop - 39.9 / full.pixelsPerDegree;
    const south = full.latTop - 69.1 / full.pixelsPerDegree;
    const cropped = readRegionSource(file, {
      ...SOURCE,
      window: { west, east, south, north },
    });
    expect(cropped.width).toBe(10);
    expect(cropped.height).toBe(30);
    expect(cropped.productWidth).toBe(40);
    expect(cropped.productHeight).toBe(120);
    expect(cropped.lonWest).toBeCloseTo(
      full.lonWest + 12 / full.pixelsPerDegreeLon,
      9
    );
    expect(cropped.latTop).toBeCloseTo(
      full.latTop - 40 / full.pixelsPerDegree,
      9
    );
    // Chaque valeur est celle du pixel (40 + r, 12 + c) de la source entière.
    for (let r = 0; r < 30; r += 1)
      for (let c = 0; c < 10; c += 1)
        expect(cropped.data[r * 10 + c]).toBe(
          full.data[(40 + r) * 40 + (12 + c)]
        );
    // L'empreinte reste celle du produit ENTIER (le fichier lu est le même).
    expect(cropped.sha256).toBe(full.sha256);
  });
});

// ---------------------------------------------------------------- la carte des raccords
describe('carte des raccords : un polygone compte s’il a une aire commune avec la fenêtre', () => {
  const rect = { west: 10, east: 20, south: 10, north: 20 };
  const polygon = (ring: Array<[number, number]>) => ({
    bbox: [
      Math.min(...ring.map((p) => p[0])),
      Math.min(...ring.map((p) => p[1])),
      Math.max(...ring.map((p) => p[0])),
      Math.max(...ring.map((p) => p[1])),
    ],
    rings: [ring],
  });

  it('un sommet dans la fenêtre', () => {
    expect(
      polygonTouchesRect(
        polygon([
          [15, 15],
          [30, 15],
          [30, 30],
          [15, 30],
          [15, 15],
        ]),
        rect
      )
    ).toBe(true);
  });

  it('la fenêtre ENTIÈRE dans le polygone (aucun sommet dedans)', () => {
    expect(
      polygonTouchesRect(
        polygon([
          [0, 0],
          [40, 0],
          [40, 40],
          [0, 40],
          [0, 0],
        ]),
        rect
      )
    ).toBe(true);
  });

  it('une bande qui traverse la fenêtre sans y avoir de sommet ni la contenir', () => {
    expect(
      polygonTouchesRect(
        polygon([
          [0, 14],
          [40, 14],
          [40, 16],
          [0, 16],
          [0, 14],
        ]),
        rect
      )
    ).toBe(true);
  });

  it('une bande oblique voisine dont la boîte englobante recouvre la fenêtre, sans la toucher', () => {
    // Triangle sous la diagonale, au sud-est : boîte [0,40] x [0,40], aucune aire commune.
    expect(
      polygonTouchesRect(
        polygon([
          [25, 0],
          [40, 0],
          [40, 40],
          [25, 0],
        ]),
        rect
      )
    ).toBe(false);
  });

  it('un polygone loin de la fenêtre', () => {
    expect(
      polygonTouchesRect(
        polygon([
          [50, 50],
          [60, 50],
          [60, 60],
          [50, 60],
          [50, 50],
        ]),
        rect
      )
    ).toBe(false);
  });

  it('lit un .dbf : noms de champs, longueurs, valeurs rognées', () => {
    const fields = [
      { name: 'MOS_IMG', length: 8 },
      { name: 'INCIDENCE', length: 6 },
    ];
    const headerLength = 32 + 32 * fields.length + 1;
    const recordLength = 1 + fields.reduce((a, f) => a + f.length, 0);
    const header = Buffer.alloc(headerLength);
    header.writeUInt32LE(2, 4);
    header.writeUInt16LE(headerLength, 8);
    header.writeUInt16LE(recordLength, 10);
    fields.forEach((f, i) => {
      header.write(f.name, 32 + 32 * i, 'latin1');
      header[32 + 32 * i + 11] = 'C'.charCodeAt(0);
      header[32 + 32 * i + 16] = f.length;
    });
    header[headerLength - 1] = 0x0d;
    const record = (a: string, b: string) =>
      Buffer.from(` ${a.padEnd(8)}${b.padEnd(6)}`, 'latin1');
    const records = readDbf(
      Buffer.concat([
        header,
        record('P02_001', '52.478'),
        record('B17_016', '42.28'),
      ])
    );
    expect(records).toEqual([
      { MOS_IMG: 'P02_001', INCIDENCE: '52.478' },
      { MOS_IMG: 'B17_016', INCIDENCE: '42.28' },
    ]);
  });
});

// ---------------------------------------------------------------- les fiches générées
describe('fiches régionales : celles que la recette et le manifeste produisent sont celles qui sont livrées', () => {
  const cases = expectedFiches() as Array<[string, Record<string, unknown>]>;

  it('il y en a une par région à bloc `fiche`', () => {
    expect(cases.length).toBeGreaterThanOrEqual(4);
  });

  it.each(cases)('%s', (id, fiche) => {
    const shipped = JSON.parse(
      readFileSync(
        join(ROOT, 'src/registry/products/tilesets', `${id}.json`),
        'utf8'
      )
    );
    expect(shipped).toEqual(fiche);
  });
});

import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * LES LECTEURS DE RELIEF DES MONDES GLACÉS (GAL-ICY-WORLDS-001), sur des entrées SYNTHÉTIQUES : le GeoTIFF
 * flottant d'Encelade, l'étiquette PDS4 de New Horizons, l'ellipsoïde triaxial, la transition vers « sans
 * mesure » et son masque. Les octets RÉELLEMENT cuits sont gardés sur leurs témoins publiés
 * (`surfaceHeights.test.ts`).
 */
const ROOT = resolve(import.meta.dirname, '../..');
const load = async () =>
  import(pathToFileURL(join(ROOT, 'scripts', 'icy-sources.mjs')).href);
const loadHeights = async () =>
  import(pathToFileURL(join(ROOT, 'scripts', 'height-sources.mjs')).href);

describe("l'ellipsoïde triaxial", () => {
  it('rend les demi-axes dans les trois directions des axes (a vers 0°, b vers 90° Est, c vers le pôle)', async () => {
    const { triaxialRadiusM } = await load();
    const radii = [256.2, 251.4, 248.6];
    expect(triaxialRadiusM(radii, 0, 0)).toBeCloseTo(256200, 6);
    expect(triaxialRadiusM(radii, 0, 90)).toBeCloseTo(251400, 6);
    expect(triaxialRadiusM(radii, 90, 0)).toBeCloseTo(248600, 6);
    expect(triaxialRadiusM(radii, -90, 123)).toBeCloseTo(248600, 6);
    // Une sphère est une sphère.
    expect(triaxialRadiusM([100, 100, 100], 37, 211)).toBeCloseTo(100000, 6);
  });
});

/** Les balises d'un GeoTIFF flottant d'Encelade, telles que `readTiffTags` les rend. */
function enceladusTags(
  overrides: Partial<{
    width: number;
    height: number;
    bits: number;
    format: number;
    ulx: number;
  }> = {}
): Map<number, unknown> {
  const radius = 256200;
  const width = overrides.width ?? 8049;
  const height = overrides.height ?? 4025;
  const scale = 200;
  return new Map<number, unknown>([
    [256, [width]],
    [257, [height]],
    [258, [overrides.bits ?? 32]],
    [259, [1]],
    [273, [0]],
    [277, [1]],
    [278, [1]],
    [279, [width * 4]],
    [339, [overrides.format ?? 3]],
    [33550, [scale, scale, 0]],
    // Le coin du fichier d'Encelade : -805 000 m, 402 600 m (étiquette Isis de l'USGS).
    [33922, [0, 0, 0, overrides.ulx ?? -805000, 402600, 0]],
    [
      34735,
      [
        1, 1, 0, 6, 1024, 0, 1, 1, 1025, 0, 1, 1, 2057, 34736, 1, 5, 2058,
        34736, 1, 6, 3075, 0, 1, 17, 3088, 34736, 1, 1,
      ],
    ],
    // doubles : 1 = méridien central (clé 3088), 5 et 6 = demi-axes de la sphère de projection.
    [34736, [0, 180, 0, 0, 0, radius, radius, 0]],
    [42113, '-3.40282265508890445e+38'],
  ]);
}

const withCenter = (tags: Map<number, unknown>): Map<number, unknown> => tags;

describe("le GeoTIFF flottant d'Encelade", () => {
  it('traite la grille utile comme le globe, remplissage retiré, méridien central à 180° donc 0 → 360° Est', async () => {
    const { float32EquirectangularGrid } = await load();
    const grid = float32EquirectangularGrid(
      withCenter(enceladusTags()),
      'encelade',
      { paddingRows: 1, paddingColumns: 1 }
    );
    expect(grid.width).toBe(8048);
    expect(grid.height).toBe(4024);
    expect(grid.westDeg).toBe(0);
    expect(grid.eastDeg).toBe(360);
    expect(grid.pixelsPerDegree).toBeCloseTo(8048 / 360, 12);
    expect(grid.radiusKm).toBe(256.2);
    // L'écart entre l'emprise déclarée et le globe exact est MESURÉ : moins d'une cellule.
    expect(grid.gridMismatchDeg).toBeLessThan(1 / 22);
    expect(grid.noData).toBeLessThan(-3e38);
  });

  it('refuse un fichier entier (entiers, compression, sphère, emprise autre que le globe)', async () => {
    const { float32EquirectangularGrid } = await load();
    expect(() =>
      float32EquirectangularGrid(
        withCenter(enceladusTags({ bits: 16, format: 2 })),
        'x',
        {
          paddingRows: 1,
          paddingColumns: 1,
        }
      )
    ).toThrow(/flottant 32 bits/);
    // Un coin décalé de 10° : l'emprise n'est plus le globe.
    expect(() =>
      float32EquirectangularGrid(
        withCenter(enceladusTags({ ulx: -805000 + 10 * 4471.41 })),
        'x',
        { paddingRows: 1, paddingColumns: 1 }
      )
    ).toThrow(/pas le globe/);
  });

  it("ne retire le remplissage qu'après avoir vérifié qu'il est entièrement absent et que rien d'autre ne l'est", async () => {
    const { cropPadding } = await load();
    const grid = {
      fullWidth: 4,
      fullHeight: 3,
      width: 3,
      height: 2,
      paddingRows: 1,
      paddingColumns: 1,
    };
    const NA = Number.NaN;
    const ok = Float32Array.from([NA, NA, NA, NA, NA, 1, 2, 3, NA, 4, 5, 6]);
    expect([...cropPadding(ok, grid, Number.isNaN)]).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    const valueInPadding = Float32Array.from([
      NA,
      NA,
      NA,
      NA,
      9,
      1,
      2,
      3,
      NA,
      4,
      5,
      6,
    ]);
    expect(() => cropPadding(valueInPadding, grid, Number.isNaN)).toThrow(
      /remplissage/
    );
    const holeInside = Float32Array.from([
      NA,
      NA,
      NA,
      NA,
      NA,
      NA,
      2,
      3,
      NA,
      4,
      5,
      6,
    ]);
    expect(() => cropPadding(holeInside, grid, Number.isNaN)).toThrow(
      /remplissage/
    );
  });

  it('la mosaïque a une ligne de remplissage en haut ET en bas : les deux sont vérifiées et retirées', async () => {
    const { cropPadding } = await load();
    const NA = Number.NaN;
    const grid = {
      fullWidth: 2,
      fullHeight: 4,
      width: 2,
      height: 2,
      paddingRows: 1,
      paddingBottomRows: 1,
      paddingColumns: 0,
    };
    const ok = Float32Array.from([NA, NA, 1, 2, 3, 4, NA, NA]);
    expect([...cropPadding(ok, grid, Number.isNaN)]).toEqual([1, 2, 3, 4]);
    // Une dernière ligne mesurée n'est pas du remplissage : refusée, pas rognée.
    const lastMeasured = Float32Array.from([NA, NA, 1, 2, 3, 4, 5, 6]);
    expect(() => cropPadding(lastMeasured, grid, Number.isNaN)).toThrow(
      /remplissage/
    );
  });
});

/** Une étiquette PDS4 réduite à ce que le lecteur confronte, au format de `nh_pluto_dtm.lblx`. */
function pds4(
  overrides: Partial<{
    unit: string;
    centre: string;
    lines: number;
    samples: number;
    missing: string;
    radius: number;
    ppd: string;
    resolution: number;
    max: number;
  }> = {}
): string {
  return `<?xml version="1.0"?><Product_Observational>
<cart:map_projection_name>Equirectangular</cart:map_projection_name>
<cart:longitude_of_central_meridian unit="deg">${overrides.centre ?? '180.0'}</cart:longitude_of_central_meridian>
<cart:pixel_resolution_x unit="m/pixel">${overrides.resolution ?? 300}</cart:pixel_resolution_x>
<cart:pixel_resolution_y unit="m/pixel">${overrides.resolution ?? 300}</cart:pixel_resolution_y>
<cart:pixel_scale_x unit="pixel/deg">${overrides.ppd ?? '69.132491671495'}</cart:pixel_scale_x>
<cart:upperleft_corner_x unit="m">-3733200</cart:upperleft_corner_x>
<cart:upperleft_corner_y unit="m">1866600</cart:upperleft_corner_y>
<cart:latitude_type>Planetocentric</cart:latitude_type>
<cart:a_axis_radius unit="m">${overrides.radius ?? 1188300}</cart:a_axis_radius>
<cart:b_axis_radius unit="m">${overrides.radius ?? 1188300}</cart:b_axis_radius>
<cart:c_axis_radius unit="m">${overrides.radius ?? 1188300}</cart:c_axis_radius>
<cart:longitude_direction>Positive East</cart:longitude_direction>
<data_type>IEEE754LSBSingle</data_type><unit>${overrides.unit ?? 'm'}</unit>
<Axis_Array><axis_name>Line</axis_name><elements>${overrides.lines ?? 12444}</elements></Axis_Array>
<Axis_Array><axis_name>Sample</axis_name><elements>${overrides.samples ?? 24888}</elements></Axis_Array>
<missing_constant>${overrides.missing ?? '0xFF7FFFFB'}</missing_constant>
<maximum>${overrides.max ?? 6490.8198242188}</maximum><minimum>-4100.8452148438</minimum>
</Product_Observational>`;
}

describe("l'étiquette PDS4 du MNT de New Horizons", () => {
  it('lit la grille de Pluton : 300 m, 69,13 px/degré, centrée à 180°, le globe en entier', async () => {
    const { parsePds4Dtm } = await load();
    const label = parsePds4Dtm(pds4(), 'pluton');
    expect(label.lines).toBe(12444);
    expect(label.samples).toBe(24888);
    expect(label.radiusKm).toBe(1188.3);
    expect(label.westDeg).toBe(0);
    expect(label.eastDeg).toBe(360);
    expect(label.gridPixelsPerDegree).toBeCloseTo(24888 / 360, 12);
    expect(label.unit).toBe('m');
    // Pluton : la grille est le globe à un tiers de cellule près.
    expect(label.gridMismatchDeg).toBeLessThan(1 / 69.13);
  });

  it('Charon, grille un pixel plus large que le globe (360,027°) : écart mesuré et rendu, moins de deux cellules', async () => {
    const { parsePds4Dtm } = await load();
    const label = parsePds4Dtm(
      pds4({
        centre: '0.0',
        lines: 6347,
        samples: 12693,
        radius: 606000,
        ppd: '35.255650890285',
      }),
      'charon'
    );
    expect(label.westDeg).toBe(-180);
    expect(label.gridMismatchDeg).toBeGreaterThan(0.02);
    expect(label.gridMismatchDeg).toBeLessThan(0.03);
  });

  it("exige l'unité de la STRUCTURE (le texte libre de Pluton dit « kilomètres » et se contredit)", async () => {
    const { parsePds4Dtm } = await load();
    expect(() => parsePds4Dtm(pds4({ unit: 'km' }), 'x')).toThrow(/unité/);
  });

  it('refuse une autre valeur absente, un pas incohérent et une grille qui ne couvre pas le globe', async () => {
    const { parsePds4Dtm } = await load();
    expect(() => parsePds4Dtm(pds4({ missing: '0x00000000' }), 'x')).toThrow(
      /valeur absente/
    );
    expect(() => parsePds4Dtm(pds4({ resolution: 500 }), 'x')).toThrow(
      /incohérents/
    );
    expect(() => parsePds4Dtm(pds4({ samples: 20000 }), 'x')).toThrow(
      /pas le globe/
    );
  });

  it('confronte les statistiques déclarées aux octets : une unité fausse ou un fichier autre est refusé', async () => {
    const { parsePds4Dtm, readFloat32Raw } = await load();
    const label = parsePds4Dtm(
      pds4({ lines: 12444, samples: 24888 }),
      'pluton'
    );
    const tiny = { ...label, lines: 2, samples: 2 };
    const floats = Float32Array.from([
      6490.8198, -4100.8452, -3.4028227e38, 12,
    ]);
    const bytes = Buffer.from(floats.buffer);
    const {
      values: read,
      minimum,
      maximum,
    } = readFloat32Raw(bytes, tiny, 'pluton');
    expect(Number.isNaN(read[2])).toBe(true);
    expect(read[0]).toBeCloseTo(6490.8198, 3);
    expect(maximum).toBeCloseTo(6490.8198, 3);
    expect(minimum).toBeCloseTo(-4100.8452, 3);
    // Les mêmes octets en kilomètres (diviser par 1000) ne passent pas : les extrêmes ne concordent plus.
    const kilometres = Buffer.from(
      Float32Array.from([6.4908, -4.1008, -3.4028227e38, 0.012]).buffer
    );
    expect(() => readFloat32Raw(kilometres, tiny, 'pluton')).toThrow(
      /unité ou fichier faux/
    );
    // Un téléchargement tronqué.
    expect(() => readFloat32Raw(bytes.subarray(0, 12), tiny, 'pluton')).toThrow(
      /octets, l'étiquette/
    );
  });
});

describe('le comblement et la transition vers « sans mesure »', () => {
  it('le comblement économe donne le même résultat que le comblement de Vénus', async () => {
    const { fillMissingLean } = await load();
    const { fillHoles } = await loadHeights();
    const width = 32;
    const height = 16;
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const a = new Float32Array(width * height);
    const missing = new Uint8Array(width * height);
    for (let k = 0; k < a.length; k += 1) {
      a[k] = Math.sin(k / 9) * 100 + rnd();
      // Un grand trou rectangulaire et des trous épars.
      const x = k % width;
      const y = Math.floor(k / width);
      if ((x > 8 && x < 20 && y > 3 && y < 11) || rnd() < 0.03) missing[k] = 1;
    }
    const venus = Float32Array.from(a);
    for (let k = 0; k < venus.length; k += 1) if (missing[k]) venus[k] = 0;
    fillHoles(venus, missing, width, height);
    const lean = Float32Array.from(a);
    const measured = Uint8Array.from(missing, (m) => (m ? 0 : 1));
    for (let k = 0; k < lean.length; k += 1) if (missing[k]) lean[k] = 0;
    fillMissingLean(lean, measured, width, height);
    for (let k = 0; k < lean.length; k += 1)
      expect(lean[k]).toBeCloseTo(venus[k], 4);
  });

  it("la distance au bord mesuré croît avec l'éloignement et un pas est-ouest se rétrécit près du pôle", async () => {
    const { distanceToMeasuredM } = await load();
    const width = 40;
    const height = 20;
    const measured = new Uint8Array(width * height);
    // Colonne 0 entièrement mesurée.
    for (let y = 0; y < height; y += 1) measured[y * width] = 1;
    const metresPerRow = 1000;
    const d = distanceToMeasuredM(measured, width, height, metresPerRow);
    // À l'équateur (lignes 9 et 10), un pas vers l'est vaut presque 1 000 m.
    expect(d[10 * width + 1]).toBeCloseTo(1000, -2);
    expect(d[10 * width + 5]).toBeGreaterThan(d[10 * width + 2]);
    // Près du pôle (ligne 0), un pas est-ouest est presque gratuit.
    expect(d[0 * width + 5]).toBeLessThan(d[10 * width + 5]);
    for (let y = 0; y < height; y += 1) expect(d[y * width]).toBe(0);
  });

  it('ramène la valeur du bord vers zéro sur la largeur déclarée, et marque les trois états', async () => {
    const { transitionToReference, COVERAGE } = await load();
    const width = 400;
    const height = 200;
    const values = new Float32Array(width * height);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        values[y * width + x] = x < 100 ? 1000 : Number.NaN;
    // Rayon 100 km : un pas vers le nord vaut π·100/200 = 1,57 km ; fondu de 20 km.
    const { state, fractions } = transitionToReference(values, width, height, {
      radiusKm: 100,
      fadeKm: 20,
    });
    const mid = 100 * width;
    expect(values[mid + 50]).toBe(1000);
    expect(state[mid + 50]).toBe(COVERAGE.measured);
    // Juste après le bord : encore presque 1 000 m, état « bord ».
    expect(state[mid + 100]).toBe(COVERAGE.edge);
    expect(values[mid + 100]).toBeGreaterThan(900);
    // Loin du bord : exactement la sphère de référence.
    expect(state[mid + 300]).toBe(COVERAGE.none);
    expect(values[mid + 300]).toBe(0);
    // Décroissance monotone dans la transition.
    let previous = values[mid + 99];
    for (let x = 100; x < 140; x += 1) {
      expect(values[mid + x]).toBeLessThanOrEqual(previous + 1e-3);
      previous = values[mid + x];
    }
    expect(fractions.measured + fractions.edge + fractions.none).toBeCloseTo(
      1,
      12
    );
    expect(fractions.measured).toBeGreaterThan(0.2);
    expect(fractions.none).toBeGreaterThan(0.3);
  });

  it('le masque est conservateur : « mesuré » exige toute la cellule, « sans mesure » aucune mesure ni transition', async () => {
    const { buildCoverageMask, COVERAGE } = await load();
    const width = 72;
    const height = 36;
    const state = new Uint8Array(width * height);
    // Longitudes −180..0 mesurées, 0..90 en transition, reste sans mesure ; la cellule de 10° est 2 colonnes de 72.
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        state[y * width + x] =
          x < 36 ? COVERAGE.measured : x < 45 ? COVERAGE.edge : COVERAGE.none;
    // Une SEULE case sans mesure dans la zone mesurée : sa cellule devient un bord.
    state[10 * width + 5] = COVERAGE.none;
    const mask = buildCoverageMask(state, width, height, {
      cellDeg: 10,
      westDeg: -180,
    });
    expect(mask.columns).toBe(36);
    expect(mask.rows).toBe(18);
    const at = (row: number, col: number) =>
      mask.cells[row * mask.columns + col];
    expect(at(0, 0)).toBe(COVERAGE.measured);
    // La case (ligne 10, colonne 5) tombe dans la cellule de ligne 5 et de colonne 2 (2 x 2 cases par cellule).
    expect(at(5, 2)).toBe(COVERAGE.edge);
    expect(at(5, 1)).toBe(COVERAGE.measured);
    expect(at(0, 20)).toBe(COVERAGE.edge);
    expect(at(0, 30)).toBe(COVERAGE.none);
    // Le texte base64 est la donnée écrite au manifeste : 36 x 18 cellules sur 2 bits.
    expect(Buffer.from(mask.data, 'base64').length).toBe(
      Math.ceil((36 * 18) / 4)
    );
  });
});

describe('une aire locale (Europe, lot 20) : son masque voit ce qu’une cellule d’un degré ne voit pas', () => {
  const grid = { factor: 2, pixelsPerDegree: 10, westDeg: 178, northDeg: 3 };

  it('un bloc entièrement mesuré est mesuré, un bloc mêlé est un bord, un bloc vide est sans mesure', async () => {
    const { buildLocalMask } = await load();
    // Six colonnes, deux rangées : mesuré, puis un bloc mêlé, puis rien.
    const state = Uint8Array.from([0, 0, 0, 1, 2, 2, 0, 0, 0, 0, 2, 2]);
    const mask = buildLocalMask(state, 6, 2, grid);
    expect(mask).toMatchObject({
      cellDeg: 0.2,
      westDeg: 178,
      northDeg: 3,
      columns: 3,
      rows: 1,
    });
    expect([...Buffer.from(mask.data, 'base64')]).toEqual([0b100100]);
  });

  it('un bloc de bord incomplet compte ses propres échantillons, pas des voisins absents', async () => {
    const { buildLocalMask } = await load();
    const mask = buildLocalMask(Uint8Array.from([2, 2, 0]), 3, 1, grid);
    expect(mask.columns).toBe(2);
    expect([...Buffer.from(mask.data, 'base64')]).toEqual([0b0010]);
  });
});

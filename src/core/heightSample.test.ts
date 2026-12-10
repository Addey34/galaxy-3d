import { describe, expect, it } from 'vitest';

import {
  effectivePitchM,
  finestLevel,
  groundRadiusKm,
  heightAboveReferenceM,
  interpolateTileM,
  measurementAt,
  nativePitchM,
  normalizeLongitude,
  peekValueM,
  servedPitchM,
  sourcesAt,
  verticalReferenceOf,
} from './heightSample';
import { decodeCoverageMask } from './heightCoverageMask';
import { GRID, modelOf, tileOf } from './surfaceMeasure.fixtures';
import { tileIndexAt } from './tilePyramid';

const linear = (lat: number, lon: number): number => 10 * lat + 5 * lon;

describe('interpolation bilinéaire d’une tuile', () => {
  it('reproduit un champ linéaire à un quantum près, en tout point de la tuile', () => {
    const model = modelOf();
    const index = tileIndexAt(4, 10.3, 20.7, GRID);
    const tile = tileOf(index, linear);
    for (const [lat, lon] of [
      [10.3, 20.7],
      [10.31234, 20.69876],
      [index.row === 0 ? 89 : 11.2, 21.9],
    ] as const) {
      const at = tileIndexAt(4, lat, lon, GRID);
      if (at.row !== index.row || at.column !== index.column) continue;
      expect(
        Math.abs(
          interpolateTileM(tile, index, model, {
            latitudeDeg: lat,
            longitudeDeg: lon,
          }) - linear(lat, lon)
        )
      ).toBeLessThanOrEqual(0.26);
    }
  });

  it('rend EXACTEMENT la valeur d’un nœud, sans lisser', () => {
    const model = modelOf();
    const index = { level: 4, row: 7, column: 21 };
    const tile = tileOf(index, linear);
    const lat = 90 - (7 * 180) / 16; // bord nord de la tuile : nœud (0, 0)
    const lon = -180 + (21 * 360) / 32;
    expect(
      interpolateTileM(tile, index, model, {
        latitudeDeg: lat,
        longitudeDeg: lon,
      })
    ).toBe(tile.values[0]! * 0.25);
  });

  it('lit la même valeur à +180° et à −180° (antiméridien), sans toucher la tuile voisine', () => {
    const model = modelOf();
    const west = tileIndexAt(4, 20, -180, GRID);
    const tile = tileOf(west, (lat, lon) => 3 * lat + 0 * lon);
    const a = interpolateTileM(tile, west, model, {
      latitudeDeg: 20,
      longitudeDeg: -180,
    });
    const b = interpolateTileM(tile, west, model, {
      latitudeDeg: 20,
      longitudeDeg: 180,
    });
    expect(a).toBe(b);
    expect(normalizeLongitude(180)).toBe(-180);
    expect(normalizeLongitude(540)).toBe(-180);
    expect(normalizeLongitude(-181)).toBe(179);
  });

  it('tient aux deux pôles et au bord extrême de la grille', () => {
    const model = modelOf();
    const north = tileIndexAt(4, 90, 0, GRID);
    const tn = tileOf(north, () => 777);
    expect(
      interpolateTileM(tn, north, model, { latitudeDeg: 90, longitudeDeg: 33 })
    ).toBe(777);
    const south = tileIndexAt(4, -90, 0, GRID);
    const ts = tileOf(south, () => -555);
    expect(
      interpolateTileM(ts, south, model, { latitudeDeg: -90, longitudeDeg: 0 })
    ).toBe(-555);
  });
});

describe('quelle tuile pour quel point', () => {
  const model = modelOf();

  it('prend l’aire fine dans l’aire, avec le socle en repli', () => {
    const inside = sourcesAt({ latitudeDeg: 1, longitudeDeg: 1 }, model);
    expect(inside.map((s) => s.index.level)).toEqual([8, 7, 4]);
    expect(inside[0]!.entry.areaName).toBe('Aire fine');
  });

  it('retombe sur le socle hors de toute aire', () => {
    const outside = sourcesAt({ latitudeDeg: 40, longitudeDeg: 40 }, model);
    expect(outside.map((s) => s.index.level)).toEqual([4]);
  });

  it('respecte un plafond de niveau', () => {
    const capped = sourcesAt({ latitudeDeg: 1, longitudeDeg: 1 }, model, 7);
    expect(capped.map((s) => s.index.level)).toEqual([7, 4]);
    expect(finestLevel(model)).toBe(8);
  });

  it('ne sort pas d’une aire pour un point sur son bord sud ou est (demi-ouvert)', () => {
    // Le bord sud de l'aire appartient à la tuile du dessous : le socle seul doit répondre.
    const onSouthEdge = sourcesAt({ latitudeDeg: 0, longitudeDeg: 1 }, model);
    expect(onSouthEdge.map((s) => s.index.level)).toEqual([4]);
  });
});

describe('finesse', () => {
  const model = modelOf();
  it('distingue le pas servi, le pas de la source et la finesse effective', () => {
    // Niveau 4 de la grille 2x1 : 512 x 2^4... 256 px x 32 colonnes = 8 192 px sur 360°.
    const served = servedPitchM(4, model);
    expect(served).toBeCloseTo((2 * Math.PI * 1737.4 * 1000) / 8192, 6);
    const native = nativePitchM(model.coverage[0]!, model)!;
    expect(native).toBeCloseTo((2 * Math.PI * 1737.4 * 1000) / 360 / 32, 6);
    expect(effectivePitchM(served, native)).toBe(Math.max(served, native));
    expect(effectivePitchM(served, null)).toBe(served);
    expect(nativePitchM({ levels: [4] }, model)).toBeNull();
  });

  it('une grille servie plus fine que la source n’améliore pas la finesse effective', () => {
    const fine = servedPitchM(8, model);
    const native = nativePitchM(model.coverage[0]!, model)!;
    expect(fine).toBeLessThan(native);
    expect(effectivePitchM(fine, native)).toBe(native);
  });
});

describe('référentiel vertical', () => {
  it('prend la sphère du produit pour un corps rond', () => {
    const ref = verticalReferenceOf(modelOf());
    expect(ref.kind).toBe('sphere');
    expect(ref.basis).toBe('datum-sphere');
    expect(
      heightAboveReferenceM(ref, { latitudeDeg: 12, longitudeDeg: 3 }, 1234)
    ).toBeCloseTo(1234, 6);
    expect(groundRadiusKm(ref, -500)).toBeCloseTo(1736.9, 9);
  });

  it('prend l’ellipsoïde de la figure d’un corps aplati, et compte la hauteur depuis lui', () => {
    const ref = verticalReferenceOf(
      modelOf({
        datumRadiusKm: 6371,
        figure: { radiiKm: [6378.1366, 6378.1366, 6356.7519] },
        geoid: { minimumMetres: -107, maximumMetres: 85.9 },
      })
    );
    expect(ref.kind).toBe('ellipsoid');
    expect(ref.basis).toBe('body-figure');
    expect(ref.geoidUndulationM).toEqual({ min: -107, max: 85.9 });
    // Au pôle : la valeur de tuile d'un sol AU RAYON polaire est −14 248,1 m (6 356,7519 - 6 371) ; sa hauteur
    // est nulle. Sans cette règle, le pôle serait lu 14 km « sous le sol ».
    expect(
      heightAboveReferenceM(ref, { latitudeDeg: 90, longitudeDeg: 0 }, -14248.1)
    ).toBeCloseTo(0, 3);
    expect(
      heightAboveReferenceM(ref, { latitudeDeg: 0, longitudeDeg: 0 }, 7136.6)
    ).toBeCloseTo(0, 3);
  });

  it('laisse sphère un corps presque rond (Mercure, aplatissement < 1e-3)', () => {
    const ref = verticalReferenceOf(
      modelOf({
        datumRadiusKm: 2439.4,
        figure: { radiiKm: [2440.53, 2440.53, 2438.26] },
      })
    );
    expect(ref.kind).toBe('sphere');
  });

  it('préfère l’ellipsoïde propre au produit (Encelade) à la figure du globe', () => {
    const ref = verticalReferenceOf(
      modelOf({
        datumRadiusKm: 252.1,
        figure: { radiiKm: [256.6, 251.4, 248.3] },
        elevationReference: {
          kind: 'triaxial-ellipsoid',
          radiiKm: [256.2, 251.4, 248.6],
        },
      })
    );
    expect(ref.basis).toBe('elevation-reference');
    expect(ref.radiiKm).toEqual([256.2, 251.4, 248.6]);
  });
});

describe('nature d’un point : mesuré, transition, sans mesure', () => {
  // Masque de 2 cellules de 90° x 180° ... écrit à la main : cellules de 90°, 4 colonnes x 2 rangées.
  function mask(cells: number[]) {
    const bytes = new Uint8Array(Math.ceil(cells.length / 4));
    cells.forEach((state, k) => {
      bytes[k >> 2]! |= state << ((k & 3) * 2);
    });
    return decodeCoverageMask({
      cellDeg: 90,
      columns: 4,
      rows: 2,
      westDeg: -180,
      northDeg: 90,
      data: btoa(String.fromCharCode(...bytes)),
    });
  }

  it('lit l’état de la cellule qui porte le point, et dit « mesuré » sans masque', () => {
    expect(measurementAt(modelOf(), { latitudeDeg: 0, longitudeDeg: 0 })).toBe(
      'measured'
    );
    const partial = modelOf({
      coverage: [
        {
          levels: [4],
          measurement: {
            measuredFraction: 0.25,
            edgeFraction: 0.25,
            noneFraction: 0.5,
            transitionKm: 20,
            // rangée nord : mesuré, transition, sans mesure, sans mesure ; rangée sud : tout sans mesure.
            mask: mask([0, 1, 2, 2, 2, 2, 2, 2]),
          },
        },
      ],
    });
    expect(
      measurementAt(partial, { latitudeDeg: 45, longitudeDeg: -135 })
    ).toBe('measured');
    expect(measurementAt(partial, { latitudeDeg: 45, longitudeDeg: -45 })).toBe(
      'edge'
    );
    expect(measurementAt(partial, { latitudeDeg: 45, longitudeDeg: 45 })).toBe(
      'none'
    );
    expect(
      measurementAt(partial, { latitudeDeg: -45, longitudeDeg: -135 })
    ).toBe('none');
    // Antiméridien : +180 et -180 désignent la même cellule.
    expect(measurementAt(partial, { latitudeDeg: 45, longitudeDeg: 180 })).toBe(
      measurementAt(partial, { latitudeDeg: 45, longitudeDeg: -180 })
    );
  });
});

describe('lecture sans réseau', () => {
  it('lit dans les tuiles déjà posées, la plus fine d’abord, sinon rien', () => {
    const model = modelOf();
    const point = { latitudeDeg: 1, longitudeDeg: 1 };
    const [fine, , base] = sourcesAt(point, model);
    const store = new Map([
      [
        `${base!.index.level}/${base!.index.row}/${base!.index.column}`,
        tileOf(base!.index, () => 100),
      ],
    ]);
    const peek = (i: { level: number; row: number; column: number }) =>
      store.get(`${i.level}/${i.row}/${i.column}`);
    expect(peekValueM(point, model, peek)).toBe(100);
    store.set(
      `${fine!.index.level}/${fine!.index.row}/${fine!.index.column}`,
      tileOf(fine!.index, () => 250)
    );
    expect(peekValueM(point, model, peek)).toBe(250);
    store.clear();
    expect(peekValueM(point, model, peek)).toBeNull();
  });
});

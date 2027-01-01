import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  heightTilePath,
  parseHeightManifest,
  SURFACE_HEIGHT_SETS,
  type HeightManifest,
} from './surfaceHeights';
import { decodeHeightTile, heightMetresAt } from '@/core/heightTile';
import { coverageAt } from '@/core/heightCoverageMask';
import { referenceRadiusKm } from '@/core/surfaceGeodesy';
import { tileBounds } from '@/core/tilePyramid';

/**
 * LES RELIEFS D'ENCELADE, DE PLUTON, DE CHARON (GAL-ICY-WORLDS-001) ET D'IO, CONFRONTÉS À DES TÉMOINS INDÉPENDANTS
 * sur les octets RÉELLEMENT livrés (les tuiles de témoins copiées dans le dépôt, les autres sont sur le service
 * de données). Trois conventions se vérifient ici, parce qu'un relief décalé d'un demi-tour ou d'un signe reste
 * plausible à l'œil : la longitude (Est, méridien central 180° pour Pluton, 0° pour Charon), le signe (un
 * cratère est un creux, un mont une bosse) et la référence (Encelade : un ellipsoïde, pas une sphère). Et une
 * quatrième, propre à ces corps : une grille globale n'est pas une couverture complète.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const setById = (id: string) =>
  [...SURFACE_HEIGHT_SETS.values()].flat().find((set) => set.id === id)!;

function manifestOf(id: string): HeightManifest {
  return parseHeightManifest(rawManifest(id));
}
function rawManifest(id: string) {
  return JSON.parse(
    readFileSync(resolve(ROOT, 'public', setById(id).manifestPath), 'utf-8')
  );
}
function tileAt(
  manifest: HeightManifest,
  index: { level: number; row: number; column: number }
) {
  const path = heightTilePath(manifest, index).slice(
    manifest.tileOrigin.length + 1
  );
  const bytes = readFileSync(resolve(ROOT, 'src/config/heightWitnesses', path));
  return decodeHeightTile(
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer,
    index
  );
}

/** Chaque sommet d'une tuile : (latitude, longitude, mètres au-dessus de la sphère de référence). */
function vertices(
  manifest: HeightManifest,
  index: { level: number; row: number; column: number }
) {
  const tile = tileAt(manifest, index);
  const b = tileBounds(index, manifest.matrix);
  const out: { lat: number; lon: number; m: number }[] = [];
  for (let y = 0; y < tile.samples; y += 1)
    for (let x = 0; x < tile.samples; x += 1)
      out.push({
        lat: b.north - ((b.north - b.south) * y) / (tile.samples - 1),
        lon: b.west + ((b.east - b.west) * x) / (tile.samples - 1),
        m: heightMetresAt(tile, x, y),
      });
  return out;
}

const distanceKm = (
  radiusKm: number,
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
) => {
  const r = Math.PI / 180;
  const c =
    Math.sin(a.lat * r) * Math.sin(b.lat * r) +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r);
  return radiusKm * Math.acos(Math.min(1, Math.max(-1, c)));
};

const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Un cratère (creux) ou un mont (bosse) : le centre contre la couronne, DANS la tuile qui le porte. */
function contrastM(
  manifest: HeightManifest,
  index: { level: number; row: number; column: number },
  centre: { lat: number; lon: number },
  radiusKm: number,
  sphereKm: number
) {
  const all = vertices(manifest, index);
  const at = (v: { lat: number; lon: number }) =>
    distanceKm(sphereKm, v, centre);
  const inner = all.filter((v) => at(v) < 0.3 * radiusKm).map((v) => v.m);
  const ring = all
    .filter((v) => at(v) > 0.9 * radiusKm && at(v) < 1.5 * radiusKm)
    .map((v) => v.m);
  expect(inner.length).toBeGreaterThan(3);
  expect(ring.length).toBeGreaterThan(50);
  return mean(inner) - mean(ring);
}

describe("Encelade : relief d'ensemble (Schenk et McKinnon 2024)", () => {
  const id = 'enceladus-cassini-schenk-dem';
  const raw = rawManifest(id);
  const manifest = manifestOf(id);

  it('est cuit au niveau 4, la grille native (22,36 px/degré contre 22,76 : pas de détail ajouté), sur la forme triaxiale', () => {
    expect(manifest.baseLevel).toBe(4);
    expect(manifest.coverage).toHaveLength(1);
    expect(manifest.coverage[0]!.measurement).toBeUndefined();
    expect(manifest.figure.source).toBe('naif-pck');
    expect(manifest.datumRadiusKm).toBe(252.1);
  });

  it('déclare sa référence ellipsoïdale ET sa confrontation aux octets : aucun résidu à trois axes au-delà de 150 m', () => {
    const reference = raw.elevationReference;
    expect(reference.kind).toBe('triaxial-ellipsoid');
    expect(reference.radiiKm).toEqual([256.2, 251.4, 248.6]);
    for (const d of reference.axisResidualMetres as number[])
      expect(Math.abs(d)).toBeLessThan(150);
    // Les hauteurs de la source (km convertis en m) : −2,73 à +2,34 km, pas des mètres (relief de 0,45 m rms ?).
    expect(reference.sourceElevationMetres.minimum).toBeLessThan(-2500);
    expect(reference.sourceElevationMetres.maximum).toBeGreaterThan(2200);
    expect(reference.rmsMetres).toBeGreaterThan(300);
    expect(reference.verticalPrecisionMetres).toEqual([25, 100]);
  });

  it("pose les pôles sur le demi-axe polaire de la source (248,6 km), pas sur 252,1 : l'aplatissement est dans les rayons", () => {
    for (const row of [0, 15]) {
      const tile = tileAt(manifest, { level: 4, row, column: 0 });
      const y = row === 0 ? 0 : tile.samples - 1;
      const poleKm = manifest.datumRadiusKm + heightMetresAt(tile, 0, y) / 1000;
      expect(Math.abs(poleKm - 248.6)).toBeLessThan(3.5);
    }
  });

  it("le terrain polaire sud, où sont les fractures (Baghdad, Damascus), est une dépression sous l'ellipsoïde", () => {
    const [a, b, c] = [256.2, 251.4, 248.6];
    const heightAboveEllipsoid = (v: {
      lat: number;
      lon: number;
      m: number;
    }) => {
      const r = Math.PI / 180;
      const x = Math.cos(v.lat * r) * Math.cos(v.lon * r);
      const y = Math.cos(v.lat * r) * Math.sin(v.lon * r);
      const z = Math.sin(v.lat * r);
      const ellipsoid =
        1000 / Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
      return manifest.datumRadiusKm * 1000 + v.m - ellipsoid;
    };
    for (const column of [27, 22]) {
      const heights = vertices(manifest, { level: 4, row: 15, column }).map(
        heightAboveEllipsoid
      );
      // Mesuré sur les octets cuits : moyenne de −408 m (Baghdad) et −455 m (Damascus).
      expect(mean(heights)).toBeLessThan(-300);
      expect(mean(heights)).toBeGreaterThan(-700);
    }
  });
});

describe('Pluton : relief mesuré sur une part du globe seulement (New Horizons, Schenk et al. 2018)', () => {
  const id = 'pluto-newhorizons-dtm';
  const raw = rawManifest(id);
  const manifest = manifestOf(id);
  const base = manifest.coverage.find((e) => e.measurement)!;

  it('ne dit pas « mesuré » partout : 45 % mesurés, moins de 2 % de transition, 54 % sans mesure', () => {
    const m = base.measurement!;
    expect(m.measuredFraction).toBeGreaterThan(0.44);
    expect(m.measuredFraction).toBeLessThan(0.47);
    expect(m.edgeFraction).toBeLessThan(0.02);
    expect(m.noneFraction).toBeGreaterThan(0.52);
    expect(m.measuredFraction + m.edgeFraction + m.noneFraction).toBeCloseTo(
      1,
      3
    );
    expect(m.transitionKm).toBe(20);
  });

  it("le masque place la zone mesurée à la longitude de Sputnik Planitia (178,7° Est) et laisse l'hémisphère sud sans mesure", () => {
    const { mask } = base.measurement!;
    expect(coverageAt(mask, 19.5, 178.7)).toBe('measured');
    // L'antipode de la zone mesurée, et le pôle sud : aucune mesure.
    expect(coverageAt(mask, 0, 0)).toBe('none');
    expect(coverageAt(mask, -80, 178)).toBe('none');
    // Charon-Pluton : une convention décalée d'un demi-tour mettrait la mesure à 358,7° Est.
    expect(coverageAt(mask, 19.5, -1.3)).not.toBe('measured');
  });

  it("les extrêmes sont ceux de l'étiquette PDS (−4 100,8 et +6 490,8 m) et tombent dans Piccard Mons et Elcano Montes", () => {
    const measured = raw.coverage[0].measurement.measuredElevationMetres;
    expect(measured.minimum).toBeCloseTo(-4100.8, 1);
    expect(measured.maximum).toBeCloseTo(6490.8, 1);
    expect(measured.declaredByLabel).toBe(true);
    const low = vertices(manifest, { level: 4, row: 11, column: 31 }).reduce(
      (best, v) => (v.m < best.m ? v : best)
    );
    expect(low.m).toBeLessThan(-4000);
    // Piccard Mons : 35,26° S, 176,79° E, 257 km (gazetteer UAI) ; le point bas est dans son disque.
    expect(distanceKm(1188.3, low, { lat: -35.26, lon: 176.79 })).toBeLessThan(
      128.5
    );
    const high = vertices(manifest, { level: 4, row: 10, column: 28 }).reduce(
      (best, v) => (v.m > best.m ? v : best)
    );
    expect(high.m).toBeGreaterThan(6400);
    // Elcano Montes : 26,04° S, 143,7° E, 488 km ; le sommet du MNT est dans son disque.
    expect(distanceKm(1188.3, high, { lat: -26.04, lon: 143.7 })).toBeLessThan(
      244
    );
  });

  it('Sputnik Planitia est le bassin : la tuile qui le porte est sous la sphère de 1,0 km au médian, et plus bas encore au niveau 5', () => {
    const l4 = vertices(manifest, { level: 4, row: 6, column: 31 }).map(
      (v) => v.m
    );
    expect(median(l4)).toBeLessThan(-500);
    const l5 = vertices(manifest, { level: 5, row: 12, column: 63 }).map(
      (v) => v.m
    );
    expect(median(l5)).toBeLessThan(-500);
  });

  it('un cratère est un creux : Coughlin (45 km, 15,2° N, 150,5° E) est sous sa couronne de plus de 1 km', () => {
    expect(
      contrastM(
        manifest,
        { level: 4, row: 6, column: 29 },
        { lat: 15.24, lon: 150.54 },
        22,
        1188.3
      )
    ).toBeLessThan(-1000);
  });

  it('les zones sans mesure sont la sphère de référence, exactement : aucune altitude, aucun détail', () => {
    for (const [row, column] of [
      [12, 0],
      [15, 0],
    ] as const) {
      const values = vertices(manifest, { level: 4, row, column }).map(
        (v) => v.m
      );
      expect(Math.min(...values)).toBe(0);
      expect(Math.max(...values)).toBe(0);
    }
  });

  it('sert son relief fin (niveau 5 et 6) sur des formations nommées, jamais sur le globe entier', () => {
    const named = manifest.coverage.filter((e) => e.areaName);
    expect(new Set(named.map((e) => e.areaName))).toEqual(
      new Set([
        'Sputnik Planitia',
        'Hillary Montes',
        'Piccard Mons',
        'Tartarus Dorsa',
      ])
    );
    expect(Math.max(...named.flatMap((e) => e.levels))).toBe(6);
    expect(raw.tiles).toBeLessThan(1500);
  });

  it('les altitudes sont des rayons au-dessus de 1 188,3 km, le rayon de référence de la source, pas celui de la fiche (1 188 km)', () => {
    expect(manifest.datumRadiusKm).toBe(1188.3);
    expect(setById(id).title).toContain('part of the surface only');
  });
});

describe('Charon : relief mesuré sur une part du globe seulement (New Horizons, Schenk et al. 2018)', () => {
  const id = 'charon-newhorizons-dtm';
  const raw = rawManifest(id);
  const manifest = manifestOf(id);
  const base = manifest.coverage.find((e) => e.measurement)!;

  it("44 % mesurés : l'hémisphère de la rencontre, centré sur le méridien 0° (grille centrée à 0°, pas à 180°)", () => {
    const m = base.measurement!;
    expect(m.measuredFraction).toBeGreaterThan(0.43);
    expect(m.measuredFraction).toBeLessThan(0.46);
    expect(m.noneFraction).toBeGreaterThan(0.52);
    const { mask } = base.measurement!;
    // Butler Mons (38,7° Est), Kubrick Mons (30,8° Est) : mesurés. L'hémisphère opposé : aucune mesure.
    expect(coverageAt(mask, -9.5, 38.7)).toBe('measured');
    expect(coverageAt(mask, 3.6, 30.8)).toBe('measured');
    expect(coverageAt(mask, 0, 180)).toBe('none');
    expect(coverageAt(mask, -60, -90)).toBe('none');
  });

  it("le point le plus bas du MNT (−14,1 km) est dans Caleuche Chasma, et le manifeste le dit sans l'étiquette (elle ne publie pas de statistiques)", () => {
    const measured = raw.coverage[0].measurement.measuredElevationMetres;
    expect(measured.minimum).toBeCloseTo(-14133.3, 1);
    expect(measured.declaredByLabel).toBe(false);
    const low = vertices(manifest, { level: 4, row: 1, column: 3 }).reduce(
      (best, v) => (v.m < best.m ? v : best)
    );
    expect(low.m).toBeLessThan(-13000);
    const features = JSON.parse(
      readFileSync(
        resolve(ROOT, 'public/assets/gazetteer/charon.json'),
        'utf-8'
      )
    ) as { name: string; lat: number; lon: number; diameterKm: number }[];
    const caleuche = features.find((f) => f.name === 'Caleuche Chasma')!;
    expect(
      distanceKm(606, low, {
        lat: caleuche.lat,
        lon: caleuche.lon > 180 ? caleuche.lon - 360 : caleuche.lon,
      })
    ).toBeLessThan(caleuche.diameterKm / 2);
  });

  it('un cratère est un creux, un mont une bosse (longitude, signe : Revati, Pirx ; Kubrick Mons, Clarke Montes)', () => {
    const crater = (
      index: { level: number; row: number; column: number },
      lat: number,
      lon: number,
      radius: number
    ) => contrastM(manifest, index, { lat, lon }, radius, 606);
    expect(
      crater({ level: 4, row: 6, column: 19 }, 20.7, 35.4, 20)
    ).toBeLessThan(-1000);
    expect(
      crater({ level: 4, row: 2, column: 6 }, 55.2, -103.7, 45)
    ).toBeLessThan(-700);
    expect(
      crater({ level: 4, row: 7, column: 18 }, 3.6, 30.8, 20)
    ).toBeGreaterThan(1000);
    expect(
      crater({ level: 4, row: 8, column: 16 }, -5.12, 7.05, 37)
    ).toBeGreaterThan(300);
  });

  it('les zones sans mesure sont la sphère de référence de 606 km, exactement', () => {
    for (const [row, column] of [
      [12, 0],
      [15, 0],
    ] as const) {
      const values = vertices(manifest, { level: 4, row, column }).map(
        (v) => v.m
      );
      expect(Math.min(...values)).toBe(0);
      expect(Math.max(...values)).toBe(0);
    }
    expect(manifest.datumRadiusKm).toBe(606);
  });

  it('sert son relief fin (niveau 5) sur des formations nommées, qui se confondent avec la grille native du MNT à 1,3 près', () => {
    const named = manifest.coverage.filter((e) => e.areaName);
    expect(new Set(named.map((e) => e.areaName))).toEqual(
      new Set([
        'Mandjet Chasma',
        'Argo Chasma',
        'Butler Mons',
        'Clarke Montes',
        'Dorothy',
      ])
    );
    expect(Math.max(...named.flatMap((e) => e.levels))).toBe(5);
  });
});

describe('Europe : cinq reliefs locaux, relatifs, et rien ailleurs (USGS, Galileo)', () => {
  const manifest = manifestOf('europa-galileo-local-dtms');
  const { mask } = manifest.coverage.find((e) => e.measurement)!.measurement!;
  const radii = [1562.6, 1560.3, 1559.5] as const;
  const above = (v: { lat: number; lon: number; m: number }): number =>
    v.m -
    (referenceRadiusKm(
      { latitudeDeg: v.lat, longitudeDeg: v.lon },
      radii,
      1560.8
    ) -
      1560.8) *
      1000;

  it('Cilix est un cratère : un fond, un rebord plus haut, à l’endroit publié et pas à son miroir', () => {
    const points = vertices(manifest, { level: 7, row: 62, column: 254 });
    const ring = (lat: number, lon: number, from: number, to: number) => {
      const near = points.filter((v) => {
        const d = distanceKm(1560.8, v, { lat, lon });
        return d >= from && d <= to;
      });
      return near.reduce((sum, v) => sum + above(v), 0) / near.length;
    };
    expect(ring(2.6, 178.1, 8, 10) - ring(2.6, 178.1, 3, 5)).toBeGreaterThan(
      100
    );
    expect(ring(2.6, 178.36, 8, 10) - ring(2.6, 178.36, 3, 5)).toBeLessThan(50);
  });

  it('le masque local voit une aire de treize kilomètres, le globe entier reste sans mesure', () => {
    expect(coverageAt(mask, -16.83, 163.06)).toBe('measured');
    expect(coverageAt(mask, 2.6, 178.1)).toBe('measured');
    expect(coverageAt(mask, 2.6, 178.1 - 360)).toBe('measured');
    expect(coverageAt(mask, 0, 0)).toBe('none');
    expect(coverageAt(mask, 9, -87)).toBe('none');
  });

  it('dit que ses altitudes sont relatives, et pose le reste sur l’ellipsoïde', () => {
    expect(manifest.elevationReference?.relative).toBe(true);
    for (const v of vertices(manifest, { level: 3, row: 7, column: 0 }))
      expect(Math.abs(above(v))).toBeLessThan(2);
  });
});

describe('ces trois reliefs sont des jeux du registre, chacun avec son manifeste et ses tuiles hors dépôt', () => {
  it.each([
    ['enceladus', 'enceladus-cassini-schenk-dem'],
    ['pluto', 'pluto-newhorizons-dtm'],
    ['charon', 'charon-newhorizons-dtm'],
  ])(
    '%s : servi par le service de données, grille de son imagerie',
    (body, id) => {
      const manifest = manifestOf(id);
      expect(setById(id).body).toBe(body);
      expect(manifest.tileOrigin).toBe(
        'https://galaxy-data.adrianguichard.dev'
      );
      expect(manifest.matrix.columnsAtLevelZero).toBe(2);
      expect(manifest.matrix.rowsAtLevelZero).toBe(1);
      expect(manifest.quantumMetres).toBe(1);
    }
  );
});

describe('Io : relief mesuré sur une part du globe seulement (Voyager 1 et Galileo, White et al. 2014)', () => {
  const id = 'io-galileo-voyager-stereo-dem';
  const raw = rawManifest(id);
  const manifest = manifestOf(id);
  const base = manifest.coverage.find((e) => e.measurement)!;
  const [a, b, c] = raw.elevationReference.radiiKm as [number, number, number];

  /** Un point nommé contre sa couronne, en mètres au-dessus de l'ELLIPSOÏDE : 14 km séparent ses axes, la sphère penche. */
  const contrast = (
    index: { level: number; row: number; column: number },
    lat: number,
    lon: number,
    radiusKm: number
  ) => {
    const r = Math.PI / 180;
    const all = vertices(manifest, index).map((v) => {
      const x = Math.cos(v.lat * r) * Math.cos(v.lon * r);
      const y = Math.cos(v.lat * r) * Math.sin(v.lon * r);
      const z = Math.sin(v.lat * r);
      const ellipsoid =
        1000 / Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
      return {
        d: distanceKm(1821.49, v, { lat, lon }),
        h: manifest.datumRadiusKm * 1000 + v.m - ellipsoid,
      };
    });
    const inner = all.filter((v) => v.d < 0.3 * radiusKm).map((v) => v.h);
    const ring = all
      .filter((v) => v.d > 0.9 * radiusKm && v.d < 1.5 * radiusKm)
      .map((v) => v.h);
    expect(inner.length).toBeGreaterThan(3);
    expect(ring.length).toBeGreaterThan(50);
    return mean(inner) - mean(ring);
  };

  it('54 % du sol mesuré, et le reste DIT sans mesure', () => {
    const m = base.measurement!;
    expect(m.measuredFraction).toBeGreaterThan(0.53);
    expect(m.measuredFraction).toBeLessThan(0.55);
    expect(m.noneFraction).toBeGreaterThan(0.3);
    expect(m.measuredFraction + m.edgeFraction + m.noneFraction).toBeCloseTo(
      1,
      3
    );
    expect(setById(id).title).toContain('part of the surface only');
  });

  it("ses altitudes se comptent depuis l'ellipsoïde, et les octets le prouvent : la sphère laisserait 8 km d'écart", () => {
    const reference = raw.elevationReference;
    expect(reference.kind).toBe('triaxial-ellipsoid');
    for (const d of reference.axisResidualMetres as number[])
      expect(Math.abs(d)).toBeLessThan(1000);
    expect((a - manifest.datumRadiusKm) * 1000).toBeGreaterThan(7000);
    expect(
      raw.coverage[0].measurement.measuredElevationMetres.maximum
    ).toBeCloseTo(16941.8, 1);
  });

  it('une montagne est une bosse, une caldeira est un creux (longitude, signe)', () => {
    const at = (level: number, row: number, column: number) => ({
      level,
      row,
      column,
    });
    // Noms, places et diamètres de l'index UAI. Mesuré : +4 601 m, +4 737 m et −1 086 m.
    const rata = contrast(at(4, 11, 30), -36.404, 158.74, 84);
    const seth = contrast(at(4, 8, 4), -10.756, -134.13, 64);
    const tohilPatera = contrast(at(4, 10, 1), -26.245, -158.09, 63);
    expect(rata).toBeGreaterThan(3000);
    expect(seth).toBeGreaterThan(3000);
    expect(tohilPatera).toBeLessThan(-700);
  });

  it('le point le plus haut de la source est dans Boösaule Montes, la plus haute montagne nommée d’Io', () => {
    const top = vertices(manifest, { level: 4, row: 8, column: 23 }).reduce(
      (best, v) => (v.m > best.m ? v : best)
    );
    // −3,749° ; 90,89° Est, 540 km (index UAI).
    expect(distanceKm(1821.49, top, { lat: -3.749, lon: 90.89 })).toBeLessThan(
      270
    );
  });

  it('au pôle Nord, sans mesure, la surface dessinée est l’ellipsoïde, à 10 m près', () => {
    const pole = vertices(manifest, { level: 4, row: 0, column: 0 })[0]!;
    expect(pole.lat).toBe(90);
    expect(coverageAt(base.measurement!.mask, pole.lat, pole.lon)).toBe('none');
    const poleKm = manifest.datumRadiusKm + pole.m / 1000;
    expect(Math.abs(poleKm - c)).toBeLessThan(0.01);
  });
});

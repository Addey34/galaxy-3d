import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  decodeHeightTile,
  heightMetresAt,
  type HeightTile,
} from '@/core/heightTile';
import { verticalReferenceOf } from '@/core/heightSample';
import {
  measureProfile,
  type MeasureOk,
  type ReliefSource,
} from '@/core/surfaceMeasure';
import { tileBounds, type TileIndex } from '@/core/tilePyramid';
import {
  heightTilePath,
  parseHeightManifest,
  SURFACE_HEIGHT_SETS,
  type HeightManifest,
} from './surfaceHeights';

/**
 * LA MESURE CONTRE LES OCTETS LIVRÉS (GAL-SURFACE-SCIENCE-001).
 *
 * `core/surfaceMeasure.test.ts` prouve la mécanique sur des champs écrits à la main. Ici, les mêmes
 * fonctions lisent les TUILES réellement livrées (Lune, Mars) ou leurs témoins (la Terre, dont les tuiles
 * vivent sur le service de données) et leurs MANIFESTES, et leurs résultats sont confrontés à ce que les
 * sources publient. Un témoin qui ne se trouve pas est un échec : « pas de tuile » ne se confond pas avec
 * « pas de relief ».
 */
const ROOT = resolve(import.meta.dirname, '../..');

function manifestOf(id: string): HeightManifest {
  const set = [...SURFACE_HEIGHT_SETS.values()]
    .flat()
    .find((candidate) => candidate.id === id)!;
  return parseHeightManifest(
    JSON.parse(readFileSync(resolve(ROOT, 'public', set.manifestPath), 'utf-8'))
  );
}

/** Une tuile livrée par le site, ou témoin d'une tuile servie ailleurs ; `null` si absente de ce dépôt. */
function shippedTile(
  manifest: HeightManifest,
  index: TileIndex
): HeightTile | null {
  const path = heightTilePath(manifest, index).slice(
    manifest.tileOrigin.length + 1
  );
  const file = manifest.tileOrigin
    ? resolve(ROOT, 'src/config/heightWitnesses', path)
    : resolve(ROOT, 'public', path);
  if (!existsSync(file)) return null;
  const bytes = readFileSync(file);
  return decodeHeightTile(
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer,
    index
  );
}

function shippedSource(
  manifest: HeightManifest
): ReliefSource & { loaded: string[] } {
  const loaded: string[] = [];
  return {
    model: manifest,
    loaded,
    peek: () => undefined,
    isCurrent: () => true,
    tile: async (index) => {
      loaded.push(`${index.level}/${index.row}/${index.column}`);
      return shippedTile(manifest, index);
    },
  };
}

async function measure(
  manifest: HeightManifest,
  a: { latitudeDeg: number; longitudeDeg: number },
  b: { latitudeDeg: number; longitudeDeg: number }
): Promise<MeasureOk> {
  const result = await measureProfile(shippedSource(manifest), a, b);
  if (result.status !== 'ok')
    throw new Error(`mesure refusée : ${result.reason}`);
  return result;
}

describe('le référentiel vertical de chaque relief livré', () => {
  // Règle écrite dans `core/heightSample.verticalReferenceOf`, confrontée ici aux manifestes RÉELS.
  const expected: Record<string, 'sphere' | 'ellipsoid'> = {
    'moon-lola-ldem': 'sphere',
    'venus-magellan-gtdr': 'sphere',
    'mercury-messenger-usgs-dem': 'sphere',
    'pluto-newhorizons-dtm': 'sphere',
    'charon-newhorizons-dtm': 'sphere',
    'mars-mola-megr': 'ellipsoid',
    'ceres-dawn-hamo-dtm': 'ellipsoid',
    'earth-etopo-2022': 'ellipsoid',
    'earth-etopo-2022-trek': 'ellipsoid',
    'enceladus-cassini-schenk-dem': 'ellipsoid',
    'io-galileo-voyager-stereo-dem': 'ellipsoid',
    'europa-galileo-local-dtms': 'ellipsoid',
  };

  it('couvre tous les jeux déclarés, sans en oublier ni en inventer', () => {
    const ids = [...SURFACE_HEIGHT_SETS.values()]
      .flat()
      .map((set) => set.id)
      .sort();
    expect(ids).toEqual(Object.keys(expected).sort());
  });

  for (const [id, kind] of Object.entries(expected))
    it(`${id} : ${kind}`, () => {
      const reference = verticalReferenceOf(manifestOf(id));
      expect(reference.kind).toBe(kind);
      // Jamais un niveau de la mer : la Terre garde le géoïde qu'elle contient, déclaré.
      if (id.startsWith('earth'))
        expect(reference.geoidUndulationM).toEqual({ min: -107, max: 85.9 });
      else expect(reference.geoidUndulationM).toBeNull();
    });

  it('Encelade est mesurée contre l’ellipsoïde triaxial que sa source publie', () => {
    const reference = verticalReferenceOf(
      manifestOf('enceladus-cassini-schenk-dem')
    );
    expect(reference.basis).toBe('elevation-reference');
    expect(reference.radiiKm).toEqual([256.2, 251.4, 248.6]);
  });

  it('déclare la finesse de la source de chaque entrée de couverture', () => {
    for (const id of Object.keys(expected))
      for (const entry of manifestOf(id).coverage)
        expect(entry.sourcePixelsPerDegree, `${id}`).toBeGreaterThan(0);
  });
});

describe('Lune : Tycho, mesuré contre les valeurs que l’équipe LROC publie', () => {
  const manifest = manifestOf('moon-lola-ldem');
  // Tycho : centre -43,3° / -11,22°, 85,29 km. Un méridien qui le traverse, du nord au sud, de rempart à rempart.
  // Rayon du rempart : 42,6 km, soit 1,41° de latitude ; ±1,6° part du terrain extérieur et reste dans l'aire fine.
  const a = { latitudeDeg: -43.3 + 1.6, longitudeDeg: -11.22 };
  const b = { latitudeDeg: -43.3 - 1.6, longitudeDeg: -11.22 };

  it('lit les altitudes de la grille à leurs nœuds exactement, sans lisser', async () => {
    const tile = shippedTile(manifest, { level: 8, row: 189, column: 240 })!;
    const bounds = tileBounds({ level: 8, row: 189, column: 240 });
    const [x, y] = [120, 80];
    const node = {
      latitudeDeg: bounds.north - ((bounds.north - bounds.south) * y) / 256,
      longitudeDeg: bounds.west + ((bounds.east - bounds.west) * x) / 256,
    };
    const other = {
      latitudeDeg:
        bounds.north - ((bounds.north - bounds.south) * (y + 30)) / 256,
      longitudeDeg:
        bounds.west + ((bounds.east - bounds.west) * (x + 20)) / 256,
    };
    const result = await measure(manifest, node, other);
    expect(result.reference.kind).toBe('sphere');
    expect(result.elevation.aM).toBeCloseTo(heightMetresAt(tile, x, y), 6);
    expect(result.elevation.bM).toBeCloseTo(
      heightMetresAt(tile, x + 20, y + 30),
      6
    );
    expect(result.resolution.levelMax).toBe(8);
  });

  it('retrouve un plancher à plus de 3,8 km sous le rempart et un pic central de 1,5 à 3 km', async () => {
    const result = await measure(manifest, a, b);
    const heights = result.samples.map((s) => s.heightM!);
    const rim = Math.max(heights[0]!, heights[heights.length - 1]!);
    const floorIndex = result.samples.findIndex(
      (s) => s.heightM === Math.min(...heights)
    );
    const floor = heights[floorIndex]!;
    // LROC : plancher « about 4700 m below the rim », pic « 2 km above the crater floor » (M. Robinson, 2011).
    // Le profil d'un méridien rencontre un rempart plus bas que le plus haut, d'où une plage et non un nombre.
    expect(rim - floor).toBeGreaterThan(3800);
    expect(rim - floor).toBeLessThan(5400);
    // Pic central : le plus haut des échantillons du tiers central, au-dessus du plancher du profil.
    const centre = heights.slice(
      Math.floor(heights.length * 0.4),
      Math.ceil(heights.length * 0.6)
    );
    const peak =
      Math.max(...centre) -
      Math.min(
        ...heights.slice(
          Math.floor(heights.length * 0.15),
          Math.ceil(heights.length * 0.85)
        )
      );
    expect(peak).toBeGreaterThan(1000);
    expect(peak).toBeLessThan(3200);
    expect(result.resolution.levelMax).toBe(8);
    // 1 024 px/° : 29,6 m natifs ; la grille de niveau 8 en sert 83 m, la plus grossière gagne.
    expect(result.resolution.nativeM).toBeCloseTo(29.6, 0);
    expect(result.resolution.effectiveM).toBeCloseTo(83.3, 0);
    expect(result.limits).not.toContain('gaps');
  });

  it('retombe sur le socle hors des aires fines, avec une finesse plus grossière dite', async () => {
    const result = await measure(
      manifest,
      { latitudeDeg: 10, longitudeDeg: 100 },
      { latitudeDeg: 12, longitudeDeg: 104 }
    );
    expect(result.resolution.levelMax).toBe(4);
    expect(result.resolution.effectiveM).toBeGreaterThan(1000);
    // Le minimum global publié par LOLA (-9 105,5 m sur nos tuiles) borne toute altitude lue.
    for (const sample of result.samples) {
      expect(sample.heightM!).toBeGreaterThan(manifest.minElevationMetres - 1);
      expect(sample.heightM!).toBeLessThan(manifest.maxElevationMetres + 1);
    }
  });
});

describe('Mars : l’ellipsoïde ôte l’aplatissement, que la sphère de 3 396 km prendrait pour du relief', () => {
  const manifest = manifestOf('mars-mola-megr');

  it('mesure un pôle à quelques kilomètres de hauteur, pas à −20 km', async () => {
    const result = await measure(
      manifest,
      { latitudeDeg: 88, longitudeDeg: 0 },
      { latitudeDeg: 88, longitudeDeg: 180 }
    );
    expect(result.reference.kind).toBe('ellipsoid');
    for (const sample of result.samples) {
      // Le rayon du sol au pôle est ~20 km sous la sphère de référence (aplatissement de la figure) …
      expect(sample.radiusKm! - 3396).toBeLessThan(-15);
      // … et la hauteur sur l'ellipsoïde est celle d'une calotte : quelques kilomètres au plus.
      expect(Math.abs(sample.heightM!)).toBeLessThan(8000);
    }
  });

  it('mesure l’Olympus Mons à plus de 18 km au-dessus des plaines voisines', async () => {
    // NASA : « about 22 km high » au-dessus des plaines. Du sommet à une plaine à l'est.
    const result = await measure(
      manifest,
      { latitudeDeg: 18.65, longitudeDeg: -133.8 },
      { latitudeDeg: 18.65, longitudeDeg: -124 }
    );
    expect(result.elevation.max!.heightM).toBeGreaterThan(20000);
    expect(result.elevation.max!.heightM).toBeLessThan(24000);
    expect(
      result.elevation.max!.heightM - result.elevation.bM!
    ).toBeGreaterThan(18000);
    expect(result.coverage.measured).toBe(result.coverage.total);
  });
});

describe('Terre : un témoin livré, l’Everest, et la déclaration de ce que la hauteur contient', () => {
  const manifest = manifestOf('earth-etopo-2022');

  it('mesure le massif à une hauteur ellipsoïdale sous l’altitude publiée de 8 849 m, et le dit', async () => {
    const result = await measure(
      manifest,
      { latitudeDeg: 27.9, longitudeDeg: 86.925 },
      { latitudeDeg: 28.08, longitudeDeg: 86.925 }
    );
    // Hauteur AU-DESSUS DE L'ELLIPSOÏDE, géoïde compris (-29 m ici) : sous 8 849 m - 29 m, et au-dessus de
    // ce que la grille de 60″ (7 856 m) donnerait. Une valeur au-dessus dirait une conversion fausse.
    expect(result.elevation.max!.heightM).toBeLessThan(8820);
    expect(result.elevation.max!.heightM).toBeGreaterThan(8000);
    expect(result.resolution.levelMax).toBe(8);
    // 240 px/° : 463 m natifs ; la grille de niveau 8 (256 intervalles par tuile de 1,125°) en sert 489 : ici la
    // grille servie est plus grossière que la source, et c'est elle qui fixe la finesse effective.
    expect(result.resolution.nativeM).toBeCloseTo(463.3, 0);
    expect(result.resolution.servedM).toBeCloseTo(488.6, 0);
    expect(result.resolution.effectiveM).toBe(result.resolution.servedM);
    expect(result.reference.geoidUndulationM).not.toBeNull();
  });
});

describe('Pluton : une grille globale n’est pas une couverture globale', () => {
  const manifest = manifestOf('pluto-newhorizons-dtm');
  const partial = manifest.coverage.find(
    (entry) => entry.measurement
  )!.measurement!;

  it('déclare une couverture partielle, dont les parts font un', () => {
    expect(partial.measuredFraction).toBeGreaterThan(0.4);
    expect(partial.measuredFraction).toBeLessThan(0.5);
    expect(partial.noneFraction).toBeGreaterThan(0.5);
  });

  it('un profil dans la zone sans mesure ne rend aucune altitude, pas même un zéro', async () => {
    // Sans mesure : la plus grande part du globe, au pôle sud (le MNT ne descend pas si bas).
    const source = {
      ...shippedSource(manifest),
      // Les tuiles de Pluton sont servies par la VM ; seules des tuiles de repli arbitraires seraient lues :
      // on fournit un socle plat (la valeur de repli du cuiseur : la sphère de référence) pour prouver que la
      // mesure ne la rend PAS comme une altitude.
      tile: async (index: TileIndex): Promise<HeightTile> => ({
        level: index.level,
        row: index.row,
        column: index.column,
        samples: 257,
        quantumMetres: 1,
        offsetMetres: 0,
        values: new Int16Array(257 * 257),
      }),
    };
    const result = await measureProfile(
      source,
      { latitudeDeg: -75, longitudeDeg: 0 },
      { latitudeDeg: -78, longitudeDeg: 40 }
    );
    if (result.status !== 'ok') throw new Error('refusé');
    expect(result.coverage.none).toBe(result.coverage.total);
    for (const sample of result.samples) {
      expect(sample.heightM).toBeNull();
      expect(sample.radiusKm).toBeNull();
    }
    expect(result.elevation.deltaM).toBeNull();
    expect(result.elevation.min).toBeNull();
    expect(result.limits).toContain('gaps');
  });
});

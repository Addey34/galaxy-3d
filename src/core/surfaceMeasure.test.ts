import { describe, expect, it } from 'vitest';

import { decodeCoverageMask } from './heightCoverageMask';
import { type ReliefModel } from './heightSample';
import {
  centralAngle,
  referenceRadiusKm,
  type GeoPoint,
} from './surfaceGeodesy';
import {
  chooseCeiling,
  MAX_PARALLEL_TILES,
  MAX_SAMPLES,
  MAX_TILES,
  measureProfile,
  MeasureAborted,
  planProfile,
  summarize,
  type MeasureOk,
  type ProfileSample,
} from './surfaceMeasure';
import { verticalReferenceOf } from './heightSample';
import { modelOf, sourceOf } from './surfaceMeasure.fixtures';

const RAD = Math.PI / 180;
const R = 1737.4;
/** 1 000 m par degré de latitude, 200 m par degré de longitude : lisible, exact en bilinéaire. */
const steep = (lat: number, lon: number): number => 1000 * lat + 200 * lon;

async function ok(
  field: (lat: number, lon: number) => number,
  a: GeoPoint,
  b: GeoPoint,
  model?: ReliefModel
): Promise<MeasureOk> {
  const result = await measureProfile(sourceOf(field, model), a, b);
  if (result.status !== 'ok')
    throw new Error(`mesure refusée : ${result.reason}`);
  return result;
}

describe('un profil sur un champ linéaire connu', () => {
  const a = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
  const b = { latitudeDeg: 2.5, longitudeDeg: 0.5 };

  it('retrouve les altitudes, la différence, les extrêmes et la pente analytiques', async () => {
    const result = await ok(steep, a, b);
    // h(A) = 1000 x 0,5 + 200 x 0,5 = 600 m ; h(B) = 2 600 m ; la sphère du produit est la référence.
    expect(result.elevation.aM).toBeCloseTo(600, 0);
    expect(result.elevation.bM).toBeCloseTo(2600, 0);
    expect(result.elevation.deltaM).toBeCloseTo(2000, 0);
    expect(result.elevation.min!.heightM).toBeCloseTo(600, 0);
    expect(result.elevation.max!.heightM).toBeCloseTo(2600, 0);
    expect(result.elevation.min!.index).toBe(0);
    expect(result.elevation.max!.index).toBe(result.samples.length - 1);
    // Pente nette : atan(2 000 m / distance), l'arc de 2° de la Lune.
    const arcM = 2 * RAD * R * 1000;
    expect(result.slope.netDeg).toBeCloseTo(
      (Math.atan(2000 / arcM) * 180) / Math.PI,
      4
    );
    // Pente maximale : le champ est linéaire, elle vaut la pente nette (au bruit du quantum près).
    expect(Math.abs(result.slope.maxDeg! - result.slope.netDeg!)).toBeLessThan(
      0.1
    );
    expect(result.slope.baselineM).toBeGreaterThanOrEqual(
      result.resolution.effectiveM
    );
  });

  it('mesure la distance sur la sphère de référence comme haversine, sans y mêler le relief', async () => {
    const result = await ok(steep, a, b);
    expect(result.distance.referenceKm).toBeCloseTo(2 * RAD * R, 6);
    expect(result.samples[0]!.distanceKm).toBe(0);
    expect(result.samples[result.samples.length - 1]!.distanceKm).toBeCloseTo(
      result.distance.referenceKm,
      9
    );
  });

  it('distingue la ligne droite 3D de la longueur du profil et de la distance sur la surface', async () => {
    const result = await ok(steep, a, b);
    const theta = centralAngle(a, b);
    const ra = R + 0.6;
    const rb = R + 2.6;
    const chord = Math.sqrt(ra * ra + rb * rb - 2 * ra * rb * Math.cos(theta));
    expect(result.distance.straightLineKm).toBeCloseTo(chord, 2);
    // Le profil suit le relief : il est plus long que la corde, et plus long que l'arc de la sphère.
    expect(result.distance.profileKm!).toBeGreaterThan(
      result.distance.straightLineKm!
    );
    expect(result.distance.profileKm!).toBeGreaterThan(
      result.distance.referenceKm
    );
    // Majoré par la somme de l'arc et du dénivelé (inégalité triangulaire).
    expect(result.distance.profileKm!).toBeLessThan(
      (result.distance.referenceKm * (R + 2.6)) / R + 2.0
    );
  });

  it('espace les échantillons d’au moins la finesse effective, et les borne', async () => {
    const result = await ok(steep, a, b);
    expect(result.samples.length).toBeLessThanOrEqual(MAX_SAMPLES);
    const step = result.samples[1]!.distanceKm * 1000;
    expect(step).toBeGreaterThanOrEqual(result.resolution.effectiveM * 0.999);
    // Une aire fine : la grille servie (niveau 8, 83 m) est plus grossière que la source (1024 px/°, 30 m).
    expect(result.resolution.levelMax).toBe(8);
    expect(result.resolution.servedM).toBeCloseTo(83.3, 0);
    expect(result.resolution.nativeM).toBeCloseTo(29.6, 0);
    expect(result.resolution.effectiveM).toBeCloseTo(83.3, 0);
    expect(result.resolution.quantumM).toBe(0.25);
  });

  it('ne demande qu’une poignée de tuiles, par quatre au plus, jamais deux fois la même', async () => {
    const source = sourceOf(steep);
    await measureProfile(source, a, b);
    expect(new Set(source.requested).size).toBe(source.requested.length);
    expect(source.requested.length).toBeLessThanOrEqual(MAX_TILES);
    expect(source.maxInFlight).toBeLessThanOrEqual(MAX_PARALLEL_TILES);
  });
});

describe('une distance plus courte que la finesse', () => {
  it('garde les altitudes des deux points et retient les pentes, en le disant', async () => {
    const result = await ok(
      steep,
      { latitudeDeg: 1, longitudeDeg: 1 },
      { latitudeDeg: 1.0002, longitudeDeg: 1 } // 6 m
    );
    expect(result.samples).toHaveLength(2);
    expect(result.limits).toContain('underResolved');
    expect(result.slope.netDeg).toBeNull();
    expect(result.slope.maxDeg).toBeNull();
    expect(result.elevation.aM).not.toBeNull();
  });
});

describe('les zones sans mesure ne deviennent jamais des altitudes', () => {
  // Un globe dont seule la moitié ouest (longitudes < 0) est mesurée : cellules de 90°, 4 colonnes x 2 rangées.
  function partialModel(): ReliefModel {
    const cells = [0, 0, 2, 2, 0, 0, 2, 2];
    const bytes = new Uint8Array(2);
    cells.forEach((state, k) => {
      bytes[k >> 2]! |= state << ((k & 3) * 2);
    });
    return modelOf({
      coverage: [
        {
          levels: [4],
          sourcePixelsPerDegree: 32,
          measurement: {
            measuredFraction: 0.5,
            edgeFraction: 0,
            noneFraction: 0.5,
            transitionKm: 20,
            mask: decodeCoverageMask({
              cellDeg: 90,
              columns: 4,
              rows: 2,
              westDeg: -180,
              northDeg: 90,
              data: btoa(String.fromCharCode(...bytes)),
            }),
          },
        },
      ],
    });
  }
  // Le repli d'une zone sans mesure est la sphère de référence : valeur de tuile 0.
  const field = (_lat: number, lon: number): number => (lon < 0 ? 500 : 0);

  it('rend null, jamais zéro, pour un échantillon sans mesure, et ne mesure que ce qui l’est', async () => {
    const result = await ok(
      field,
      { latitudeDeg: 10, longitudeDeg: -60 },
      { latitudeDeg: 10, longitudeDeg: 60 },
      partialModel()
    );
    const none = result.samples.filter((s) => s.kind === 'none');
    expect(none.length).toBeGreaterThan(0);
    for (const sample of none) {
      expect(sample.heightM).toBeNull();
      expect(sample.radiusKm).toBeNull();
    }
    const measured = result.samples.filter((s) => s.kind === 'measured');
    expect(measured.length).toBeGreaterThan(0);
    for (const sample of measured) expect(sample.heightM).toBeCloseTo(500, 0);
    // B est sans mesure : aucune différence d'altitude, aucune ligne droite 3D, aucune longueur de profil.
    expect(result.elevation.bM).toBeNull();
    expect(result.elevation.deltaM).toBeNull();
    expect(result.distance.straightLineKm).toBeNull();
    expect(result.distance.profileKm).toBeNull();
    // Les extrêmes ne portent que sur le mesuré : le zéro de repli ne devient pas le minimum.
    expect(result.elevation.min!.heightM).toBeCloseTo(500, 0);
    expect(result.limits).toContain('gaps');
    expect(result.coverage.none + result.coverage.measured).toBe(
      result.coverage.total
    );
  });

  it('une mesure entièrement mesurée n’annonce aucune lacune', async () => {
    const result = await ok(
      field,
      { latitudeDeg: 10, longitudeDeg: -170 },
      { latitudeDeg: 10, longitudeDeg: -100 },
      partialModel()
    );
    expect(result.limits).not.toContain('gaps');
    expect(result.coverage.measured).toBe(result.coverage.total);
    expect(result.distance.profileKm).not.toBeNull();
  });
});

describe('une tuile qui manque', () => {
  const a = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
  const b = { latitudeDeg: 1.5, longitudeDeg: 0.5 };

  it('retombe sur le socle, plus grossier, et le dit par le niveau et la finesse', async () => {
    const source = sourceOf(steep);
    // Toutes les tuiles du niveau 8 échouent.
    const original = source.tile;
    source.tile = async (index) => (index.level === 8 ? null : original(index));
    const result = await measureProfile(source, a, b);
    if (result.status !== 'ok') throw new Error('refusé');
    // Le niveau 7 couvre aussi l'aire : c'est lui qui répond, plus grossier que 8.
    expect(result.resolution.levelMax).toBe(7);
    expect(result.resolution.servedM).toBeGreaterThan(83.4);
    expect(result.elevation.deltaM).toBeCloseTo(1000, 0);
  });

  it('rend « indisponible » quand rien ne répond, jamais un zéro', async () => {
    const source = sourceOf(steep);
    source.tile = async () => null;
    const result = await measureProfile(source, a, b);
    if (result.status !== 'ok') throw new Error('refusé');
    expect(result.coverage.unavailable).toBe(result.coverage.total);
    expect(result.elevation.deltaM).toBeNull();
    expect(result.elevation.min).toBeNull();
    for (const sample of result.samples) expect(sample.heightM).toBeNull();
  });
});

describe('les bornes', () => {
  it('abaisse le niveau pour tenir dans le plafond de tuiles, et le dit', async () => {
    const model = modelOf();
    const points = [
      { latitudeDeg: 0.1, longitudeDeg: 0.1 },
      { latitudeDeg: 2.7, longitudeDeg: 2.7 },
    ];
    expect(chooseCeiling(points, model, 16).reduced).toBe(false);
    const tight = chooseCeiling(points, model, 1);
    expect(tight.ceiling).toBe(4);
    expect(tight.reduced).toBe(true);
    const result = await measureProfile(
      sourceOf(steep),
      points[0]!,
      points[1]!,
      { maxTiles: 1 }
    );
    if (result.status !== 'ok') throw new Error('refusé');
    expect(result.limits).toContain('levelReduced');
    expect(result.resolution.levelMax).toBe(4);
  });

  it('plafonne les échantillons sur un très long profil', () => {
    const plan = planProfile(
      { latitudeDeg: 0, longitudeDeg: 0 },
      { latitudeDeg: 0, longitudeDeg: 90 },
      modelOf(),
      verticalReferenceOf(modelOf())
    );
    if (typeof plan === 'string') throw new Error(plan);
    expect(plan.points).toHaveLength(MAX_SAMPLES);
    expect(plan.stepKm * 1000).toBeGreaterThan(plan.pitchM);
  });

  it('refuse deux points confondus ou antipodaux', async () => {
    const same = await measureProfile(
      sourceOf(steep),
      { latitudeDeg: 5, longitudeDeg: 5 },
      { latitudeDeg: 5, longitudeDeg: 5 }
    );
    expect(same).toEqual({ status: 'error', reason: 'samePoint' });
    const anti = await measureProfile(
      sourceOf(steep),
      { latitudeDeg: 5, longitudeDeg: 5 },
      { latitudeDeg: -5, longitudeDeg: -175 }
    );
    expect(anti).toEqual({ status: 'error', reason: 'antipodal' });
  });
});

describe('une mesure périmée ne rend rien', () => {
  const a = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
  const b = { latitudeDeg: 2.5, longitudeDeg: 0.5 };

  it('lève quand l’appelant abandonne avant la lecture', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      measureProfile(sourceOf(steep), a, b, { signal: controller.signal })
    ).rejects.toBeInstanceOf(MeasureAborted);
  });

  it('lève quand le relief attaché change pendant la lecture', async () => {
    const source = sourceOf(steep);
    const original = source.tile;
    let calls = 0;
    source.tile = async (index) => {
      calls += 1;
      if (calls === 2) source.alive = false;
      return original(index);
    };
    await expect(measureProfile(source, a, b)).rejects.toBeInstanceOf(
      MeasureAborted
    );
    // Et elle s'arrête : elle ne lit pas toutes les tuiles après coup.
    expect(calls).toBeLessThan(8);
  });
});

describe('antiméridien et pôles', () => {
  it('franchit l’antiméridien : tous les échantillons lus, hauteurs continues', async () => {
    const result = await ok(
      (lat) => 100 * lat,
      { latitudeDeg: 1, longitudeDeg: 179.5 },
      { latitudeDeg: 2, longitudeDeg: -179.5 }
    );
    expect(result.coverage.measured).toBe(result.coverage.total);
    const longitudes = result.samples.map((s) => s.longitudeDeg);
    expect(longitudes.some((lon) => lon > 179.5 || lon < -179.5)).toBe(true);
    // Hauteur = 100 x latitude, quel que soit le côté de la couture.
    for (const sample of result.samples)
      expect(sample.heightM).toBeCloseTo(100 * sample.latitudeDeg, 0);
    // La distance est celle du petit arc (~1,1°), pas du tour du globe.
    expect(result.distance.referenceKm).toBeLessThan(2 * RAD * R * 1.2);
  });

  it('traverse un pôle : le profil monte jusqu’à 90° puis redescend', async () => {
    const result = await ok(
      (lat) => 10 * lat,
      { latitudeDeg: 89, longitudeDeg: 0 },
      { latitudeDeg: 89, longitudeDeg: 180 }
    );
    const top = Math.max(...result.samples.map((s) => s.latitudeDeg));
    // Le pôle tombe entre deux échantillons (pas de 0,3 km) : le plus haut en est à moins d'un km.
    expect(top).toBeGreaterThan(89.97);
    expect(result.elevation.max!.heightM).toBeGreaterThan(899);
    expect(result.elevation.max!.heightM).toBeLessThanOrEqual(900.3);
    expect(result.elevation.aM).toBeCloseTo(890, 0);
    expect(result.elevation.bM).toBeCloseTo(890, 0);
    expect(result.elevation.deltaM!).toBeCloseTo(0, 0);
  });
});

describe('un corps aplati : la figure n’est pas une altitude', () => {
  // Un sol qui suit EXACTEMENT l'ellipsoïde (hauteur nulle partout) : la valeur de tuile est le rayon de
  // l'ellipsoïde moins celui du produit, soit des dizaines de km entre l'équateur et le pôle.
  const radii: [number, number, number] = [6378.137, 6378.137, 6356.7523];
  const model = modelOf({
    datumRadiusKm: 6371,
    figure: { radiiKm: radii },
    quantumMetres: 0.25,
    coverage: [{ levels: [3, 4], sourcePixelsPerDegree: 8 }],
  });
  const flatGround = (lat: number, lon: number): number =>
    (referenceRadiusKm({ latitudeDeg: lat, longitudeDeg: lon }, radii, 6371) -
      6371) *
    1000;

  it('compte la hauteur depuis l’ellipsoïde : un sol à hauteur nulle est lu à hauteur nulle', async () => {
    // Le champ varie de 14 km entre l'équateur et le pôle, les tuiles étant quantifiées sur 16 bits à 0,25 m : on
    // reste sous ±8 km en se limitant à des latitudes moyennes ; la hauteur est lue en TUILE à un quantum près.
    const sub = (lat: number, lon: number): number =>
      flatGround(lat, lon) - flatGround(45, lon);
    const shifted = modelOf({
      ...model,
      datumRadiusKm: 6371 + flatGround(45, 0) / 1000,
    });
    const result = await ok(
      sub,
      { latitudeDeg: 30, longitudeDeg: 10 },
      { latitudeDeg: 60, longitudeDeg: 10 },
      shifted
    );
    // La longitude n'entre pas dans le champ (ellipsoïde de révolution) : flatGround(45, lon) est constant.
    expect(result.reference.kind).toBe('ellipsoid');
    for (const sample of result.samples)
      expect(Math.abs(sample.heightM!)).toBeLessThan(10);
    // Sur une SPHÈRE, le même sol monterait de l'équateur vers 30° puis descendrait : des kilomètres de relief fictif.
    const asSphere = result.samples.map(
      (s) => s.radiusKm! - result.reference.datumRadiusKm
    );
    expect(Math.max(...asSphere) - Math.min(...asSphere)).toBeGreaterThan(1);
  });

  it('une bosse de 500 m sur la figure se mesure 500 m, où qu’elle soit', async () => {
    const bump = (lat: number, lon: number): number =>
      flatGround(lat, lon) - flatGround(45, lon) + (lat > 45 ? 500 : 0);
    const shifted = modelOf({
      ...model,
      datumRadiusKm: 6371 + flatGround(45, 0) / 1000,
    });
    const result = await ok(
      bump,
      { latitudeDeg: 30, longitudeDeg: 10 },
      { latitudeDeg: 60, longitudeDeg: 10 },
      shifted
    );
    expect(result.elevation.deltaM).toBeCloseTo(500, -1);
  });
});

describe('les grandeurs d’un profil écrit à la main', () => {
  const reference = verticalReferenceOf(modelOf());
  const sample = (
    distanceKm: number,
    heightM: number | null,
    kind: ProfileSample['kind'] = 'measured'
  ): ProfileSample => ({
    distanceKm,
    latitudeDeg: distanceKm / 30,
    longitudeDeg: 0,
    kind,
    level: 4,
    radiusKm: heightM === null ? null : R + heightM / 1000,
    heightM,
  });
  const input = (distanceKm: number, effectiveM: number) => ({
    reference,
    a: { latitudeDeg: 0, longitudeDeg: 0 },
    b: { latitudeDeg: distanceKm / 30, longitudeDeg: 0 },
    plan: {
      points: [],
      distanceKm,
      stepKm: distanceKm / 3,
      pitchM: effectiveM,
    },
    nativeM: null,
    servedM: effectiveM,
    effectiveM,
    quantumM: 0.5,
    levels: [4],
    filledFraction: null,
    reduced: false,
  });

  it('trouve la pente maximale sur le segment le plus raide, avec sa base', () => {
    const result = summarize(
      [sample(0, 0), sample(1, 100), sample(2, 100), sample(3, 400)],
      input(3, 500)
    );
    // Segment 3 : +300 m sur 1 000 m = 16,7°.
    expect(result.slope.maxDeg).toBeCloseTo(
      (Math.atan(0.3) * 180) / Math.PI,
      6
    );
    expect(result.slope.maxIndex).toBe(2);
    expect(result.slope.baselineM).toBeCloseTo(1000, 6);
    expect(result.elevation.deltaM).toBe(400);
    expect(result.slope.netDeg).toBeCloseTo(
      (Math.atan(400 / 3000) * 180) / Math.PI,
      6
    );
  });

  it('donne le signe d’une descente', () => {
    const result = summarize(
      [sample(0, 300), sample(1, 0), sample(2, 0)],
      input(2, 100)
    );
    expect(result.slope.maxDeg!).toBeLessThan(0);
    expect(result.elevation.deltaM).toBe(-300);
  });

  it('retient les pentes d’un profil plus court que la finesse', () => {
    const result = summarize([sample(0, 0), sample(0.01, 5)], input(0.01, 500));
    expect(result.limits).toContain('underResolved');
    expect(result.slope.maxDeg).toBeNull();
    expect(result.slope.netDeg).toBeNull();
  });

  it('saute les paires dont un échantillon n’est pas mesuré', () => {
    const result = summarize(
      [sample(0, 0), sample(1, null, 'none'), sample(2, 50), sample(3, 60)],
      input(3, 100)
    );
    expect(result.slope.maxIndex).toBe(2);
    expect(result.limits).toContain('gaps');
    expect(result.distance.profileKm).toBeNull();
  });
});

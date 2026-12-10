import { describe, expect, it } from 'vitest';

import { verticalReferenceOf } from './heightSample';
import {
  chooseCeiling,
  MAX_PARALLEL_TILES,
  MAX_TILES,
  measureProfile,
  planProfile,
  summarize,
  type MeasureOk,
  type ProfileSample,
} from './surfaceMeasure';
import { modelOf, sourceOf } from './surfaceMeasure.fixtures';
import type { GeoPoint } from './surfaceGeodesy';

/**
 * LE BUDGET DE TUILES D'UNE MESURE ET LA RÉSOLUTION DES PENTES (GAL-SURFACE-SCIENCE-001, continuation).
 *
 * Deux défauts de la première livraison, rejoués ici :
 *  - le plafond de tuiles s'appliquait aux premières lectures SEULES : les replis avaient leur propre plafond, et
 *    quand même le niveau le plus grossier dépassait le budget, toutes les tuiles étaient demandées ;
 *  - le profil était planifié à la finesse du niveau le plus fin, AVANT le plafond de niveau et avant les replis :
 *    une pente locale pouvait être annoncée sur une base plus courte que la finesse des données réellement lues.
 *
 * Le relief de l'essai : niveau 4 partout (tuiles de 11,25 degrés, 1,33 km de pas), niveaux 7 et 8 sur une aire de
 * 2,8125 degrés (167 m et 83 m de pas). Les champs sont doux pour tenir dans les entiers 16 bits des tuiles.
 */
const gentle = (lat: number, lon: number): number => 10 * lat + 2 * lon;
const key = (index: { level: number; row: number; column: number }): string =>
  `${index.level}/${index.row}/${index.column}`;

const A: GeoPoint = { latitudeDeg: 0.1, longitudeDeg: 0.1 };
const B: GeoPoint = { latitudeDeg: 2.7, longitudeDeg: 2.7 };

async function ok(
  source: ReturnType<typeof sourceOf>,
  a: GeoPoint,
  b: GeoPoint,
  maxTiles?: number
): Promise<MeasureOk> {
  const result = await measureProfile(source, a, b, { maxTiles });
  if (result.status !== 'ok') throw new Error(`refusé : ${result.reason}`);
  return result;
}

/** Combien de tuiles une mesure propre demande, pour dimensionner les budgets des essais. */
async function cleanTiles(): Promise<number> {
  const source = sourceOf(gentle);
  await ok(source, A, B);
  return source.requested.length;
}

describe('un seul budget de tuiles pour TOUTE la mesure, replis compris', () => {
  it('compte les replis dans le budget : des échecs partout, et pas une requête de plus que le plafond', async () => {
    const clean = await cleanTiles();
    expect(clean).toBeGreaterThan(MAX_PARALLEL_TILES);
    const asked = new Set<string>();
    const source = sourceOf(gentle);
    const original = source.tile;
    // Toutes les tuiles du niveau 8 échouent : il faudrait des replis, mais le budget est déjà dépensé.
    source.tile = async (index) => {
      asked.add(key(index));
      return index.level === 8 ? null : original(index);
    };
    const result = await ok(source, A, B, clean);
    // Chaque tuile demandée l'est UNE fois, échec compris : le décompte est celui des requêtes.
    expect(asked.size).toBeLessThanOrEqual(clean);
    expect(result.tiles.requested).toBe(asked.size);
    expect(result.tiles.max).toBe(clean);
    // Plus de budget pour le repli : les points sont indisponibles, DITS faute de budget, jamais un zéro.
    expect(result.limits).toContain('budget');
    expect(result.coverage.unavailable).toBe(result.coverage.total);
    expect(result.tiles.deniedPoints).toBe(result.coverage.total);
    for (const sample of result.samples) {
      expect(sample.kind).toBe('unavailable');
      expect(sample.why).toBe('budget');
      expect(sample.heightM).toBeNull();
    }
  });

  it('sert avec ce qui reste de budget : les tuiles les plus partagées d’abord, le point restant est déclaré', async () => {
    const clean = await cleanTiles();
    const run = async (room: number): Promise<MeasureOk> => {
      const source = sourceOf(gentle);
      const original = source.tile;
      source.tile = async (index) =>
        index.level === 8 ? null : original(index);
      const result = await ok(source, A, B, clean + room);
      expect(result.tiles.requested).toBeLessThanOrEqual(clean + room);
      expect(source.requested.length).toBeLessThanOrEqual(clean + room);
      return result;
    };
    // Deux places : deux tuiles du niveau 7 portent presque toute la diagonale ; le seul point qui tombe dans une
    // troisième tuile (au coin) est refusé faute de budget, et DIT.
    const two = await run(2);
    expect(two.resolution.levelMax).toBe(7);
    expect(two.tiles.deniedPoints).toBe(1);
    expect(two.coverage.measured).toBe(two.coverage.total - 1);
    expect(two.limits).toContain('budget');
    // Trois places : tout est servi, plus rien n'est refusé.
    const three = await run(3);
    expect(three.coverage.measured).toBe(three.coverage.total);
    expect(three.limits).not.toContain('budget');
  });

  it('suit plusieurs replis : niveau 8, puis 7, puis 4, tant que le budget le permet', async () => {
    const source = sourceOf(gentle);
    const original = source.tile;
    source.tile = async (index) => (index.level >= 7 ? null : original(index));
    const result = await ok(source, A, B);
    expect(result.coverage.measured).toBe(result.coverage.total);
    expect(result.resolution.levelMax).toBe(4);
    expect(result.resolution.levelMin).toBe(4);
    expect(result.tiles.requested).toBeLessThanOrEqual(MAX_TILES);
    expect(new Set(source.requested).size).toBe(source.requested.length);
    expect(source.maxInFlight).toBeLessThanOrEqual(MAX_PARALLEL_TILES);
  });

  it('des échecs de tuiles dispersés : jamais une tuile demandée deux fois, jamais au-delà du budget', async () => {
    const clean = sourceOf(gentle);
    await ok(clean, A, B);
    const failing = new Set(clean.requested.slice(0, 3));
    const source = sourceOf(gentle);
    source.fail = failing;
    const result = await ok(source, A, B);
    expect(new Set(source.requested).size).toBe(source.requested.length);
    expect(source.requested.length).toBeLessThanOrEqual(MAX_TILES);
    expect(result.tiles.requested).toBe(source.requested.length);
    expect(result.coverage.measured).toBe(result.coverage.total);
  });
});

describe('le niveau le plus grossier dépasse le budget', () => {
  // De 0,5 à 60,5 degrés de latitude : six tuiles du niveau 4 (11,25 degrés de haut).
  const north: GeoPoint = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
  const south: GeoPoint = { latitudeDeg: 60.5, longitudeDeg: 0.5 };

  it('ne demande pas plus de tuiles que le budget, sert d’abord les deux extrémités, et déclare le reste', async () => {
    const source = sourceOf(gentle);
    const result = await ok(source, north, south, 2);
    expect(source.requested.length).toBeLessThanOrEqual(2);
    expect(result.tiles.requested).toBeLessThanOrEqual(2);
    expect(result.limits).toContain('levelReduced');
    expect(result.limits).toContain('budget');
    // Les deux extrémités sont mesurées : la différence d'altitude existe.
    expect(result.elevation.aM).not.toBeNull();
    expect(result.elevation.bM).not.toBeNull();
    expect(result.elevation.deltaM).toBeCloseTo(600, 0);
    // Les points sans tuile sont indisponibles AVEC leur raison, sans altitude, sans trait.
    const denied = result.samples.filter((sample) => sample.why === 'budget');
    expect(denied.length).toBe(result.tiles.deniedPoints);
    expect(denied.length).toBeGreaterThan(0);
    for (const sample of denied) {
      expect(sample.kind).toBe('unavailable');
      expect(sample.heightM).toBeNull();
      expect(sample.radiusKm).toBeNull();
    }
    expect(result.distance.profileKm).toBeNull();
  });

  it('sert plus de points quand le budget croît, sans jamais le dépasser', async () => {
    const served: number[] = [];
    for (const budget of [2, 3, 6]) {
      const source = sourceOf(gentle);
      const result = await ok(source, north, south, budget);
      expect(source.requested.length).toBeLessThanOrEqual(budget);
      served.push(result.coverage.measured);
    }
    expect(served[1]!).toBeGreaterThan(served[0]!);
    expect(served[2]!).toBeGreaterThan(served[1]!);
  });

  it('choisit le plafond de niveau comme avant : la tuile la plus grossière quand rien ne tient', () => {
    const points = [north, south];
    const tight = chooseCeiling(points, modelOf(), 1);
    expect(tight.ceiling).toBe(4);
    expect(tight.reduced).toBe(true);
  });
});

describe('la finesse des pentes suit les données effectivement lues', () => {
  it('replanifie à la finesse du niveau retenu : plus de pas plus serré que la grille lue', async () => {
    const a: GeoPoint = { latitudeDeg: 0.5, longitudeDeg: 0.5 };
    const b: GeoPoint = { latitudeDeg: 2.5, longitudeDeg: 0.5 };
    const reference = verticalReferenceOf(modelOf());
    const fine = planProfile(a, b, modelOf(), reference);
    const coarse = planProfile(a, b, modelOf(), reference, undefined, 4);
    if (typeof fine === 'string' || typeof coarse === 'string')
      throw new Error('plan refusé');
    expect(coarse.points.length).toBeLessThan(fine.points.length);
    expect(coarse.stepKm * 1000).toBeGreaterThanOrEqual(coarse.pitchM * 0.999);
    // Le niveau 4 est plus grossier que le 8 : l'espacement croît d'autant.
    expect(coarse.pitchM).toBeGreaterThan(fine.pitchM * 10);

    const result = await ok(sourceOf(gentle), a, b, 1);
    expect(result.limits).toContain('levelReduced');
    expect(result.resolution.levelMax).toBe(4);
    const step = result.samples[1]!.distanceKm * 1000;
    expect(step).toBeGreaterThanOrEqual(result.resolution.effectiveM * 0.999);
    // La base de la pente maximale n'est jamais sous la finesse effective du niveau lu.
    expect(result.slope.baselineM!).toBeGreaterThanOrEqual(
      result.resolution.effectiveM * 0.999
    );
  });

  it('un repli vers des tuiles plus grossières élargit la fenêtre de la pente, la base annoncée est la vraie', async () => {
    // Une rampe qui ne commence qu'à l'est de 1,40625 degré (une limite de tuile), là où les tuiles du niveau 8
    // échouent : la pente maximale est lue sur des échantillons du niveau 7 (167 m), espacés de 130 m.
    const edge = 1.40625;
    const field = (_lat: number, lon: number): number =>
      lon < edge ? 0 : 5000 * (lon - edge);
    const source = sourceOf(field);
    const original = source.tile;
    source.tile = async (index) =>
      index.level === 8 && index.column >= 258 ? null : original(index);
    const result = await ok(
      source,
      { latitudeDeg: 1.0, longitudeDeg: 1.0 },
      { latitudeDeg: 1.3, longitudeDeg: 1.8 }
    );
    const levels = new Set(result.samples.map((sample) => sample.level));
    expect(levels).toEqual(new Set([7, 8]));
    // L'espacement (environ 130 m) est SOUS la finesse du niveau 7 : aucune paire voisine ne suffit sur ces tuiles.
    const step = result.samples[1]!.distanceKm * 1000;
    expect(step).toBeGreaterThan(result.samples[0]!.pitchM!);
    expect(step).toBeLessThan(166.6);
    const { maxIndex, maxEndIndex, baselineM, maxDeg } = result.slope;
    expect(maxIndex).not.toBeNull();
    // La fenêtre de la pente maximale englobe des échantillons du niveau 7 ...
    const window = result.samples.slice(maxIndex!, maxEndIndex! + 1);
    expect(window.some((sample) => sample.level === 7)).toBe(true);
    const needed = Math.max(...window.map((sample) => sample.pitchM!));
    expect(needed).toBeGreaterThan(166);
    // ... elle compte plus de deux échantillons, et sa base est sa distance réelle, jamais sous la finesse qu'elle lit.
    expect(maxEndIndex! - maxIndex!).toBeGreaterThanOrEqual(2);
    const run =
      (result.samples[maxEndIndex!]!.distanceKm -
        result.samples[maxIndex!]!.distanceKm) *
      1000;
    expect(baselineM).toBeCloseTo(run, 6);
    expect(run).toBeGreaterThanOrEqual(needed * 0.999999);
    // La pente suit la rampe (5000 m par degré de longitude, 30,3 km par degré) : environ 9,4 degrés.
    expect(maxDeg!).toBeGreaterThan(8);
    expect(maxDeg!).toBeLessThan(11);
  });
});

describe('les pentes d’un profil de résolution mixte, écrit à la main', () => {
  const reference = verticalReferenceOf(modelOf());
  const sample = (
    distanceKm: number,
    heightM: number | null,
    pitchM?: number,
    kind: ProfileSample['kind'] = 'measured'
  ): ProfileSample => ({
    distanceKm,
    latitudeDeg: distanceKm / 30,
    longitudeDeg: 0,
    kind,
    level: 4,
    radiusKm: heightM === null ? null : 1737.4 + heightM / 1000,
    heightM,
    pitchM,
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

  it('un échantillon plus grossier que l’espacement élargit la fenêtre, et la base annoncée l’est aussi', () => {
    // Espacement de 1 000 m ; le dernier échantillon est lu sur une grille de 1 500 m.
    const result = summarize(
      [
        sample(0, 0, 500),
        sample(1, 0, 500),
        sample(2, 0, 500),
        sample(3, 300, 1500),
      ],
      input(3, 500)
    );
    // Le dernier segment (1 000 m) est SOUS 1 500 m : il n'est pas annoncé. La fenêtre qui suffit part de
    // l'échantillon 1 (2 000 m), pente 300 / 2 000.
    expect(result.slope.maxIndex).toBe(1);
    expect(result.slope.maxEndIndex).toBe(3);
    expect(result.slope.baselineM).toBeCloseTo(2000, 6);
    expect(result.slope.maxDeg).toBeCloseTo(
      (Math.atan(300 / 2000) * 180) / Math.PI,
      6
    );
    // La pente NETTE A-B reste à part : 300 m sur 3 000 m.
    expect(result.slope.netDeg).toBeCloseTo(
      (Math.atan(300 / 3000) * 180) / Math.PI,
      6
    );
  });

  it('retient la pente quand aucune fenêtre mesurée n’atteint la finesse', () => {
    const result = summarize(
      [sample(0, 0, 5000), sample(1, 200, 5000), sample(2, 0, 5000)],
      input(2, 5000)
    );
    expect(result.limits).toContain('underResolved');
    expect(result.slope.maxDeg).toBeNull();
    expect(result.slope.baselineM).toBeNull();
  });

  it('une fenêtre ne traverse jamais un échantillon sans mesure', () => {
    const result = summarize(
      [
        sample(0, 0, 1500),
        sample(1, null, undefined, 'none'),
        sample(2, 400, 1500),
        sample(3, 400, 1500),
      ],
      input(3, 500)
    );
    // 0 -> 2 enjambe le trou : exclu. 2 -> 3 (1 000 m) est sous 1 500 m : exclu. Aucune pente.
    expect(result.slope.maxDeg).toBeNull();
    expect(result.limits).toContain('gaps');
  });

  it('sans finesse par échantillon, la finesse globale tient lieu (un profil écrit à la main)', () => {
    const result = summarize(
      [sample(0, 0), sample(1, 100), sample(2, 100), sample(3, 400)],
      input(3, 500)
    );
    expect(result.slope.maxIndex).toBe(2);
    expect(result.slope.maxEndIndex).toBe(3);
    expect(result.slope.baselineM).toBeCloseTo(1000, 6);
  });
});

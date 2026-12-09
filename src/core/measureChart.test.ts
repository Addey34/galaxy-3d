import { describe, expect, it } from 'vitest';

import {
  buildChart,
  MIN_SPAN_M,
  nearestSample,
  niceStep,
} from './measureChart';
import { summarize, type ProfileSample } from './surfaceMeasure';
import { verticalReferenceOf } from './heightSample';
import { modelOf } from './surfaceMeasure.fixtures';

const reference = verticalReferenceOf(modelOf());
const frame = {
  width: 300,
  height: 100,
  pad: { left: 10, right: 10, top: 10, bottom: 10 },
};

function sample(
  distanceKm: number,
  heightM: number | null,
  kind: ProfileSample['kind'] = 'measured'
): ProfileSample {
  return {
    distanceKm,
    latitudeDeg: 0,
    longitudeDeg: distanceKm / 30,
    kind,
    level: 4,
    radiusKm: heightM === null ? null : 1737.4 + heightM / 1000,
    heightM,
  };
}

function result(samples: ProfileSample[], lengthKm: number) {
  return summarize(samples, {
    reference,
    a: { latitudeDeg: 0, longitudeDeg: 0 },
    b: { latitudeDeg: 0, longitudeDeg: lengthKm / 30 },
    plan: {
      points: [],
      distanceKm: lengthKm,
      stepKm: lengthKm / (samples.length - 1),
      pitchM: 100,
    },
    nativeM: null,
    servedM: 100,
    effectiveM: 100,
    quantumM: 1,
    levels: [4],
    filledFraction: null,
    reduced: false,
  });
}

describe('géométrie du profil', () => {
  it('place le plus bas en bas du cadre et le plus haut en haut', () => {
    const chart = buildChart(
      result([sample(0, 0), sample(5, 100), sample(10, 50)], 10),
      frame
    );
    expect(chart.yMinM).toBeLessThanOrEqual(0);
    expect(chart.yMaxM).toBeGreaterThanOrEqual(100);
    expect(chart.xs[0]).toBe(10);
    expect(chart.xs[2]).toBe(290);
    // y du plus haut échantillon < y du plus bas (le haut du cadre est vers 0).
    expect(chart.ys[1]!).toBeLessThan(chart.ys[0]!);
    expect(chart.runs).toHaveLength(1);
    expect(chart.bands).toHaveLength(0);
  });

  it('interrompt le trait aux lacunes, et les montre en bandes, jamais à zéro', () => {
    const chart = buildChart(
      result(
        [
          sample(0, 10),
          sample(1, 20),
          sample(2, null, 'none'),
          sample(3, null, 'none'),
          sample(4, 30),
          sample(5, 40),
        ],
        5
      ),
      frame
    );
    expect(chart.runs).toHaveLength(2);
    expect(chart.bands).toHaveLength(1);
    expect(chart.bands[0]!.kind).toBe('none');
    expect(chart.bands[0]!.x1).toBeGreaterThan(chart.bands[0]!.x0);
    expect(chart.ys[2]).toBeNull();
    // Aucune ordonnée de repli : l'échelle verticale ne contient que les valeurs mesurées.
    expect(chart.yMinM).toBeLessThanOrEqual(10);
    expect(chart.yMinM).toBeGreaterThan(-5);
  });

  it('distingue la transition et l’absence de mesure dans des bandes différentes', () => {
    const chart = buildChart(
      result(
        [
          sample(0, 10),
          sample(1, null, 'transition'),
          sample(2, null, 'none'),
          sample(3, 20),
        ],
        3
      ),
      frame
    );
    expect(chart.bands.map((band) => band.kind)).toEqual([
      'transition',
      'none',
    ]);
  });

  it('ne trace jamais un échantillon non mesuré, même muni d’une hauteur', () => {
    // Garde en profondeur : le calcul ne donne pas de hauteur à un tel échantillon, le tracé ne s'y fie pas.
    const chart = buildChart(
      result([sample(0, 10), sample(1, 99, 'transition'), sample(2, 20)], 2),
      frame
    );
    expect(chart.runs).toHaveLength(2);
    expect(chart.bands.map((band) => band.kind)).toEqual(['transition']);
  });

  it('calcule l’exagération verticale : 1 quand le profil est à l’échelle', () => {
    // 10 km de long sur 280 unités, 200 m de dénivelé sur 80 unités : 80/200 par m contre 280/10000 par m.
    const chart = buildChart(
      result([sample(0, 0), sample(10, 200)], 10),
      frame
    );
    const innerRange = chart.yMaxM - chart.yMinM;
    expect(chart.exaggeration!).toBeCloseTo(80 / innerRange / (280 / 10000), 6);
    expect(chart.exaggeration!).toBeGreaterThan(5);
  });

  it('garde un cadre lisible sur un profil plat', () => {
    const chart = buildChart(result([sample(0, 12), sample(5, 12)], 5), frame);
    expect(chart.yMaxM).toBeGreaterThan(chart.yMinM);
    expect(Number.isFinite(chart.exaggeration!)).toBe(true);
    // Une plaine ne s'étire pas sur toute la hauteur : l'étendue ne descend jamais sous le minimum.
    expect(chart.yMaxM - chart.yMinM).toBeGreaterThanOrEqual(MIN_SPAN_M);
    // Le trait d'un profil plat reste au milieu du cadre, pas collé en haut ni en bas.
    const y = chart.ys[0]!;
    expect(y).toBeGreaterThan(40);
    expect(y).toBeLessThan(70);
  });

  it('retrouve l’échantillon le plus proche d’une abscisse', () => {
    const chart = buildChart(
      result([sample(0, 0), sample(5, 10), sample(10, 5)], 10),
      frame
    );
    expect(nearestSample(chart, 12)).toBe(0);
    expect(nearestSample(chart, 150)).toBe(1);
    expect(nearestSample(chart, 400)).toBe(2);
  });

  it('choisit des pas ronds', () => {
    expect(niceStep(100, 4)).toBe(20);
    expect(niceStep(9000, 4)).toBe(2000);
    expect(niceStep(0.7, 4)).toBe(0.2);
    expect(niceStep(0, 4)).toBe(1);
  });
});

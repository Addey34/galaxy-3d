import { describe, expect, it } from 'vitest';
import {
  bestViewDirection,
  candidateDirections,
  surfaceSamples,
  viewScore,
  type Vec3,
} from './craftView';

/** Une plaque carrée de demi-côté `half`, perpendiculaire à un axe : deux triangles, comme un panneau solaire d'un fichier de la NASA. */
function plate(normal: 0 | 1 | 2, half = 0.7, at = 0): number[] {
  const [a, b] = [0, 1, 2].filter((i) => i !== normal) as [number, number];
  const corner = (u: number, v: number): number[] => {
    const p = [0, 0, 0];
    p[normal] = at;
    p[a] = u * half;
    p[b] = v * half;
    return p;
  };
  return [
    ...[corner(-1, -1), corner(1, -1), corner(1, 1)].flat(),
    ...[corner(-1, -1), corner(1, 1), corner(-1, 1)].flat(),
  ];
}
const dot = (a: Vec3, b: Vec3): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const best = (triangles: number[], sun: Vec3, from: Vec3): Vec3 =>
  bestViewDirection(surfaceSamples(triangles), sun, from, 1);

describe('angle d observation initial', () => {
  it('les points se répartissent selon l aire, avec la normale de leur face', () => {
    const samples = surfaceSamples([...plate(0, 0.8), ...plate(2, 0.4)], 1000);
    let big = 0;
    for (let i = 0; i < samples.length; i += 6)
      if (Math.abs(samples[i + 3]!) > 0.99) big += 1;
    // Quatre fois l'aire, quatre points sur cinq.
    expect(big / 1000).toBeCloseTo(0.8, 2);
  });

  it('une plaque vaut plus de face que par la tranche, et presque rien du côté de l ombre', () => {
    const samples = surfaceSamples(plate(0));
    const sun: Vec3 = [1, 0, 0];
    const face = viewScore(samples, [1, 0, 0], sun, 1);
    expect(viewScore(samples, [0, 0, 1], sun, 1)).toBeLessThan(face / 5);
    expect(viewScore(samples, [-1, 0, 0], sun, 1)).toBeLessThan(face / 5);
  });

  it('un panneau dont la tranche est vue : la vue pivote vers sa face éclairée', () => {
    expect(best(plate(0), [1, 0, 0], [0, 0, 1])[0]).toBeGreaterThan(0.6);
  });

  it('un grand panneau vu par son dos : la caméra passe devant, même si elle est déjà du côté du Soleil', () => {
    // Le cas de Deep Impact : le Soleil éclaire la face +X de biais, la caméra regarde la face -X, large et noire.
    const sun: Vec3 = [0.3, 0, 0.954];
    const from: Vec3 = [-0.6, 0, 0.8];
    expect(dot(sun, from)).toBeGreaterThan(0.15);
    expect(best(plate(0), sun, from)[0]).toBeGreaterThan(0);
  });

  it('une vue déjà lisible ne tourne pas pour un gain nul', () => {
    const from: Vec3 = [0.98, 0.199, 0];
    expect(best(plate(0), [1, 0, 0], from)).toBe(from);
  });

  it('ce qui est devant cache ce qui est derrière', () => {
    const sun: Vec3 = [0, 0, 1];
    const lit = viewScore(surfaceSamples(plate(2, 0.5, -0.5)), sun, sun, 1);
    // La même plaque éclairée, avec devant elle une plaque de même taille, éclairée aussi : pas un point de plus.
    const both = surfaceSamples(
      [...plate(2, 0.5, -0.5), ...plate(2, 0.5, 0.5)],
      12000
    );
    expect(viewScore(both, sun, sun, 1)).toBeCloseTo(lit, 0);
  });

  it('jamais par en dessous ni tout droit d en haut, et sans surface la direction d arrivée', () => {
    for (const d of candidateDirections()) {
      expect(d[1]).toBeGreaterThanOrEqual(-0.2);
      expect(d[1]).toBeLessThanOrEqual(0.85);
    }
    expect(best([], [1, 0, 0], [0, 0, 1])).toEqual([0, 0, 1]);
  });
});

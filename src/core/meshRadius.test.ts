import { describe, expect, it } from 'vitest';
import { meshRadiusAlong } from './meshRadius';

/** Un octaèdre de sommets à 1 (x), 2 (y) et 3 (z). */
const POSITIONS = [1, 0, 0, -1, 0, 0, 0, 2, 0, 0, -2, 0, 0, 0, 3, 0, 0, -3];
const INDICES = [
  0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5,
];

describe('le sol d’un modèle dans une direction', () => {
  it('rend la distance au sommet, à l’arête et dans la face', () => {
    expect(meshRadiusAlong(POSITIONS, INDICES, 1, 0, 0)).toBeCloseTo(1, 9);
    expect(meshRadiusAlong(POSITIONS, INDICES, 0, 0, -1)).toBeCloseTo(3, 9);
    // La face vérifie |x| + |y| / 2 + |z| / 3 = 1.
    const d = 1 / Math.sqrt(3);
    expect(meshRadiusAlong(POSITIONS, INDICES, d, -d, d)).toBeCloseTo(
      1 / (d * (1 + 1 / 2 + 1 / 3)),
      9
    );
    expect(
      meshRadiusAlong(POSITIONS, INDICES, Math.SQRT1_2, Math.SQRT1_2, 0)
    ).toBeCloseTo(Math.SQRT2 / 1.5, 9);
  });

  it('lit un maillage déplié comme un maillage indexé', () => {
    const flat = INDICES.flatMap((i) => POSITIONS.slice(3 * i, 3 * i + 3));
    expect(meshRadiusAlong(flat, null, 0.6, 0, 0.8)).toBeCloseTo(
      meshRadiusAlong(POSITIONS, INDICES, 0.6, 0, 0.8)!,
      12
    );
  });

  it('prend le point le plus éloigné quand la direction traverse deux surfaces', () => {
    const outer = POSITIONS.map((v) => v * 2);
    const two = [...POSITIONS, ...outer];
    const both = [...INDICES, ...INDICES.map((i) => i + 6)];
    expect(meshRadiusAlong(two, both, 0, 1, 0)).toBeCloseTo(4, 9);
  });

  it('rend null quand aucune face ne se trouve devant', () => {
    expect(
      meshRadiusAlong([1, -1, -1, 1, 1, -1, 1, 0, 1], null, -1, 0, 0)
    ).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  bestViewDirection,
  candidateDirections,
  silhouetteArea,
  type Vec3,
} from './craftView';

/** Points d'une tige le long d'un axe (un mât) et d'un disque plat dans un plan. */
function rod(axis: 0 | 1 | 2, half = 1): number[] {
  const out: number[] = [];
  for (let i = -20; i <= 20; i += 1) {
    const p = [0, 0, 0];
    p[axis] = (i / 20) * half;
    out.push(...p);
  }
  return out;
}
function disc(normal: 0 | 1 | 2, radius = 1): number[] {
  const out: number[] = [];
  for (let r = 0; r <= 20; r += 1)
    for (let k = 0; k < 40; k += 1) {
      const a = (k / 40) * 2 * Math.PI;
      const p = [0, 0, 0];
      const plane = [0, 1, 2].filter((i) => i !== normal);
      p[plane[0]!] = Math.cos(a) * (r / 20) * radius;
      p[plane[1]!] = Math.sin(a) * (r / 20) * radius;
      out.push(...p);
    }
  return out;
}

describe('angle d observation initial', () => {
  it('une tige vue par le bout n est qu un point, vue de côté c est toute sa longueur', () => {
    const points = rod(1);
    expect(silhouetteArea(points, [0, 1, 0], 1)).toBeLessThan(
      silhouetteArea(points, [1, 0, 0], 1) / 10
    );
  });

  it('un mât le long de Y : la meilleure vue est de côté, jamais le long du mât', () => {
    const toward: Vec3 = [1, 0.2, 0];
    const best = bestViewDirection(rod(1), toward, [0.3, 0.9, 0.1]);
    expect(Math.abs(best[1])).toBeLessThan(0.85);
  });

  it('un panneau dont la tranche est vue : la vue pivote vers sa face, du côté éclairé', () => {
    // Panneau plat dans le plan YZ (normale X) ; la caméra arrive tranche, depuis Z.
    const best = bestViewDirection(disc(0), [1, 0, 0], [0, 0, 1]);
    expect(Math.abs(best[0])).toBeGreaterThan(0.6);
    // Du côté du Soleil.
    expect(best[0]).toBeGreaterThan(0);
  });

  it('une vue déjà lisible ne tourne pas pour un gain nul : une sphère garde la direction d arrivée', () => {
    const sphere: number[] = [];
    for (let i = 0; i < 400; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / 400;
      const r = Math.sqrt(1 - y * y);
      sphere.push(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r);
    }
    const fallback: Vec3 = [0.6, 0.3, 0.74];
    const best = bestViewDirection(sphere, [0.6, 0.3, 0.74], fallback);
    const dot =
      best[0] * fallback[0] + best[1] * fallback[1] + best[2] * fallback[2];
    expect(dot).toBeGreaterThan(0.9);
  });

  it('jamais par en dessous ni tout droit d en haut, et sans points la direction d arrivée', () => {
    for (const d of candidateDirections()) {
      expect(d[1]).toBeGreaterThanOrEqual(-0.2);
      expect(d[1]).toBeLessThanOrEqual(0.85);
    }
    expect(bestViewDirection([], [1, 0, 0], [0, 0, 1])).toEqual([0, 0, 1]);
  });
});

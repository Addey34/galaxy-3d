import { describe, expect, it } from 'vitest';
import {
  halve,
  laplacianEnergy,
  residualStats,
  sharpnessReport,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/lib/sharpness.mjs';

/** NETTETÉ SANS ILLUSION (AC1) : un grain blanc ajouté gonfle le laplacien sans ajouter de structure. */
const W = 256;
const H = 128;
let seed = 7;
const rnd = (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32 - 0.5;
};
/** Une image lisse (sinusoïdes basses fréquences) et la même avec un grain blanc de +-6 niveaux. */
function pair(): { clean: Uint8Array; grainy: Uint8Array } {
  const clean = new Uint8Array(W * H);
  const grainy = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = 128 + 50 * Math.sin(x / 9) * Math.cos(y / 7);
      clean[y * W + x] = Math.round(v);
      grainy[y * W + x] = Math.max(
        0,
        Math.min(255, Math.round(v + 12 * rnd()))
      );
    }
  return { clean, grainy };
}

describe('mesure de netteté', () => {
  it('un grain blanc donne plus de laplacien, un résidu blanc et le verdict de grain', () => {
    const { clean, grainy } = pair();
    const r = sharpnessReport(grainy, clean, W, H);
    expect(laplacianEnergy(grainy, W, H)).toBeGreaterThan(
      2 * laplacianEnergy(clean, W, H)
    );
    expect(r.fullGridRatio).toBeGreaterThan(2);
    expect(Math.abs(r.autocorrelation)).toBeLessThan(0.25);
    expect(r.grainSuspected).toBe(true);
  });

  it('deux images identiques : rapports 1, résidu nul, pas de grain', () => {
    const { clean } = pair();
    const r = sharpnessReport(clean, clean, W, H);
    expect(r.fullGridRatio).toBeCloseTo(1, 10);
    expect(r.rms).toBe(0);
    expect(r.grainSuspected).toBe(false);
  });

  it('une vraie structure fine (même résidu, mais corrélé) n’est PAS prise pour du grain', () => {
    const { clean } = pair();
    const sharp = new Uint8Array(clean);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        sharp[y * W + x] = Math.max(
          0,
          Math.min(255, clean[y * W + x]! + Math.round(10 * Math.sin(x / 2.5)))
        );
    const r = sharpnessReport(sharp, clean, W, H);
    expect(Math.abs(r.autocorrelation)).toBeGreaterThan(0.25);
    expect(r.grainSuspected).toBe(false);
  });

  it('la demi-grille moyenne les blocs 2 x 2 et le résidu est calculé sur la bande centrale', () => {
    const g = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
    const h = halve(g, 4, 2);
    expect(Array.from(h.gray)).toEqual([35, 55]);
    expect(residualStats(g, g, 4, 2).rms).toBe(0);
  });
});

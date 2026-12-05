import { describe, expect, it } from 'vitest';
import { createRenderScaleGovernor } from './renderScale';

/** Joue `seconds` secondes d'images de `ms` et rend les échelles proposées, avec leur instant. */
function play(
  g: ReturnType<typeof createRenderScaleGovernor>,
  from: number,
  seconds: number,
  ms: number | ((scale: number) => number)
): { out: [number, number][]; end: number } {
  const out: [number, number][] = [];
  let t = from;
  while (t < from + seconds * 1000) {
    const frame = typeof ms === 'function' ? ms(g.scale) : ms;
    t += frame;
    const next = g.push(frame, t);
    if (next !== null) out.push([Math.round(t), next]);
  }
  return { out, end: t };
}

describe('gouverneur de résolution', () => {
  it('ne bouge jamais sur un appareil qui tient ses images', () => {
    const g = createRenderScaleGovernor();
    expect(play(g, 0, 120, 16).out).toEqual([]);
    expect(play(g, 0, 120, 30).out).toEqual([]);
  });

  it('descend par échelons sur un appareil lent, plancher à 0,5', () => {
    const g = createRenderScaleGovernor();
    const { out } = play(g, 0, 60, 120);
    expect(out.map((o) => o[1])).toEqual([0.75, 0.5]);
    expect(g.scale).toBe(0.5);
  });

  it('chaque changement attend le délai entre deux changements', () => {
    const g = createRenderScaleGovernor();
    const { out } = play(g, 0, 60, 120);
    expect(out[1]![0] - out[0]![0]).toBeGreaterThanOrEqual(4000);
  });

  it('ignore les images énormes (onglet caché) et les durées invalides', () => {
    const g = createRenderScaleGovernor();
    for (let i = 0; i < 40; i += 1) {
      expect(g.push(5000, i * 5000)).toBeNull();
      expect(g.push(NaN, i)).toBeNull();
    }
    expect(g.scale).toBe(1);
  });

  it('remonte quand la durée PRÉVUE est confortable, pas avant', () => {
    const g = createRenderScaleGovernor(0.5);
    // 12 ms à 0,5 : prévu à 0,75 = 12 x 2,25 = 27 < 31 : remonte
    const up = play(g, 0, 20, 12).out;
    expect(up[0]![1]).toBe(0.75);
    const g2 = createRenderScaleGovernor(0.5);
    // 20 ms à 0,5 : prévu 45 : reste
    expect(play(g2, 0, 60, 20).out).toEqual([]);
  });

  it('verrouille la remontée après un rebond : pas d’oscillation', () => {
    const g = createRenderScaleGovernor();
    // Coût proportionnel aux pixels : 70 ms à 1, 39 ms à 0,75 (sous 45), 17 ms à 0,5
    const cost = (s: number): number => 70 * s * s;
    const r1 = play(g, 0, 30, cost);
    expect(g.scale).toBeLessThan(1);
    const changes = r1.out.length;
    const r2 = play(g, r1.end, 300, cost);
    // Sur 5 minutes à coût constant, au plus un aller-retour de rebond puis le verrou tient.
    expect(r2.out.length).toBeLessThanOrEqual(changes + 4);
    const tail = play(g, r2.end, 120, cost);
    expect(tail.out.length).toBeLessThanOrEqual(2);
  });
});

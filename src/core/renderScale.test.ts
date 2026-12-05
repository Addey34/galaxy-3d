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

import {
  createRenderScaleController,
  resolveRenderScaleMode,
} from './renderScale';

describe('reset du gouverneur', () => {
  it('efface fenêtre, délais et verrou : repart neuf à l’échelle donnée', () => {
    const g = createRenderScaleGovernor();
    play(g, 0, 60, 120);
    expect(g.scale).toBe(0.5);
    g.reset(1);
    expect(g.scale).toBe(1);
    // Neuf : pas de délai hérité, une nouvelle descente est possible tout de suite après 6 images lentes.
    const out = play(g, 0, 2, 120).out;
    expect(out[0]?.[1]).toBe(0.75);
  });
});

/** Un environnement simulé : mode de qualité, XR, échelle posée. */
function makeEnv() {
  const state = { auto: true, xr: false, scale: 1, applied: [] as number[] };
  return {
    state,
    env: {
      isAuto: () => state.auto,
      isXR: () => state.xr,
      current: () => state.scale,
      apply: (s: number) => {
        state.scale = s;
        state.applied.push(s);
      },
    },
  };
}
function run(
  c: ReturnType<typeof createRenderScaleController>,
  from: number,
  seconds: number,
  ms: number
): number {
  let t = from;
  while (t < from + seconds * 1000) {
    t += ms;
    c.frame(ms, t);
  }
  return t;
}

describe('contrôleur : le gouverneur suit l’échelle réellement posée', () => {
  it('auto dégradé -> qualité explicite -> retour auto : pleine résolution, puis état neuf', () => {
    const { state, env } = makeEnv();
    const c = createRenderScaleController(env);
    let t = run(c, 0, 40, 120);
    expect(state.scale).toBe(0.5);
    // Qualité explicite : 1 immédiatement, gouverneur remis à zéro, aucune descente pendant le choix.
    state.auto = false;
    t = run(c, t, 10, 120);
    expect(state.scale).toBe(1);
    expect(c.governor.scale).toBe(1);
    // Retour en auto, appareil encore lent : descend de nouveau, sans verrou ni fenêtre hérités.
    state.auto = true;
    state.applied.length = 0;
    run(c, t, 30, 120);
    expect(state.applied[0]).toBe(0.75);
    expect(state.scale).toBe(0.5);
  });

  it('retour en auto sur un appareil rapide : reste à 1 (rien d’hérité)', () => {
    const { state, env } = makeEnv();
    const c = createRenderScaleController(env);
    let t = run(c, 0, 40, 120);
    state.auto = false;
    t = run(c, t, 5, 16);
    state.auto = true;
    state.applied.length = 0;
    run(c, t, 60, 16);
    expect(state.applied).toEqual([]);
    expect(state.scale).toBe(1);
  });

  it('XR : les images sont ignorées, la reprise repart neuve', () => {
    const { state, env } = makeEnv();
    const c = createRenderScaleController(env);
    let t = run(c, 0, 40, 120);
    expect(state.scale).toBe(0.5);
    state.xr = true;
    state.applied.length = 0;
    t = run(c, t, 30, 120);
    expect(state.applied).toEqual([]);
    state.xr = false;
    // La première image après la session n'est pas une mesure ; l'état est resynchronisé sur l'échelle posée.
    run(c, t, 0.2, 120);
    expect(c.governor.scale).toBe(0.5);
  });

  it('une échelle changée hors du gouverneur le resynchronise', () => {
    const { state, env } = makeEnv();
    const c = createRenderScaleController(env);
    run(c, 0, 3, 16);
    state.scale = 0.75; // ?render-scale fixé à la main, ou autre code
    c.frame(16, 3016);
    expect(c.governor.scale).toBe(0.75);
  });
});

describe('mode de l’échelle de résolution', () => {
  it('visiteur : auto ; navigateur piloté : constant ; ?render-scale explicite l’emporte', () => {
    expect(resolveRenderScaleMode('', false)).toEqual({ kind: 'auto' });
    expect(resolveRenderScaleMode('', true)).toEqual({ kind: 'off' });
    expect(resolveRenderScaleMode('?render-scale=auto', true)).toEqual({
      kind: 'auto',
    });
    expect(resolveRenderScaleMode('?render-scale=off', false)).toEqual({
      kind: 'off',
    });
    expect(resolveRenderScaleMode('?render-scale=0.5', true)).toEqual({
      kind: 'fixed',
      scale: 0.5,
    });
    expect(resolveRenderScaleMode('?render-scale=7', false)).toEqual({
      kind: 'off',
    });
  });
});

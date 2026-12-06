import { describe, expect, it } from 'vitest';
import {
  buildOpacityProfile,
  opacityOfTau,
  profileToRgba,
} from './ringProfile';
import { RING_STRUCTURES } from '@/config/ringStructures';

describe('opacityOfTau', () => {
  it('suit 1 - exp(-tau)', () => {
    expect(opacityOfTau(0)).toBe(0);
    expect(opacityOfTau(1)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(opacityOfTau(0.1)).toBeCloseTo(0.0951625819640404, 12);
  });
});

describe('buildOpacityProfile', () => {
  const span = { innerKm: 0, outerKm: 1000 };

  it('est vide hors des bandes', () => {
    const p = buildOpacityProfile(
      [{ innerKm: 400, outerKm: 500, tau: 1 }],
      span,
      1000
    );
    expect(p[100]).toBe(0);
    expect(p[900]).toBe(0);
    expect(p[450]).toBeCloseTo(opacityOfTau(1), 6);
  });

  it('conserve la profondeur couverte : une bande plus fine que le texel est moyennée', () => {
    // texel de 1 km, bande de 0,25 km : couverture 0,25
    const p = buildOpacityProfile(
      [{ innerKm: 10.5, outerKm: 10.75, tau: 1 }],
      span,
      1000
    );
    expect(p[10]).toBeCloseTo(0.25 * opacityOfTau(1), 6);
  });

  it('empile des bandes qui se recouvrent par transmissions multipliées', () => {
    const p = buildOpacityProfile(
      [
        { innerKm: 0, outerKm: 1000, tau: 0.5 },
        { innerKm: 0, outerKm: 1000, tau: 0.5 },
      ],
      span,
      10
    );
    expect(p[3]).toBeCloseTo(opacityOfTau(1), 6);
  });

  it('refuse les entrées invalides', () => {
    expect(() => buildOpacityProfile([], span, 1)).toThrow();
    expect(() =>
      buildOpacityProfile([], { innerKm: 5, outerKm: 5 }, 10)
    ).toThrow();
    expect(() =>
      buildOpacityProfile([{ innerKm: 9, outerKm: 3, tau: 1 }], span, 10)
    ).toThrow();
  });
});

describe('profileToRgba', () => {
  it('porte l’opacité dans le canal vert (alphaMap de three.js)', () => {
    const rgba = profileToRgba(new Float32Array([0, 0.5, 1]));
    expect(Array.from(rgba.subarray(0, 4))).toEqual([255, 0, 255, 255]);
    expect(rgba[5]).toBe(128);
    expect(rgba[9]).toBe(255);
  });
});

describe('structures publiées', () => {
  it('chaque bande tient dans le disque dessiné, sauf halo/gossamer tronqués par construction', () => {
    for (const s of Object.values(RING_STRUCTURES)) {
      for (const b of s.bands) {
        expect(b.outerKm).toBeGreaterThan(b.innerKm);
        expect(b.innerKm).toBeGreaterThanOrEqual(s.span.innerKm);
        expect(b.outerKm).toBeLessThanOrEqual(s.span.outerKm);
        expect(b.tau).toBeGreaterThan(0);
      }
    }
  });

  it('l’anneau epsilon d’Uranus est résolu (plusieurs texels) à 8192 échantillons', () => {
    const u = RING_STRUCTURES['uranus']!;
    const texelKm = (u.span.outerKm - u.span.innerKm) / 8192;
    expect(58.1 / texelKm).toBeGreaterThan(15);
  });
});

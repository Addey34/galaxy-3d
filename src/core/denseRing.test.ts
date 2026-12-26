import { describe, expect, it } from 'vitest';
import {
  PHASE_EXPONENT,
  bandedProfile,
  coarsenProfile,
  decodeProfile,
  denseRingIoverF,
  litFactor,
  particlePhase,
  phaseNormalisation,
  slantOpacity,
  tauAt,
  unlitFactor,
} from './denseRing';

const MU = Math.sin((20 * Math.PI) / 180);
const MU0 = Math.sin((12 * Math.PI) / 180);

describe('lumière d’un anneau dense', () => {
  it('normalise la loi de phase : sa moyenne sur la sphère vaut 1', () => {
    const steps = 4000;
    let mean = 0;
    for (let i = 0; i < steps; i++) {
      const deg = ((i + 0.5) * 180) / steps;
      mean +=
        (particlePhase(deg) * Math.sin((deg * Math.PI) / 180) * Math.PI) /
        (2 * steps);
    }
    expect(mean).toBeCloseTo(1, 4);
    expect(phaseNormalisation(0)).toBeCloseTo(1, 5);
    expect(particlePhase(0)).toBeCloseTo(
      phaseNormalisation(PHASE_EXPONENT) * Math.PI ** PHASE_EXPONENT,
      9
    );
  });

  it('un anneau mince est aussi clair des deux côtés, un anneau opaque a une face noire', () => {
    const thin = 1e-4;
    expect(litFactor(thin, MU, MU0) / unlitFactor(thin, MU, MU0)).toBeCloseTo(
      1,
      2
    );
    expect(litFactor(thin, MU, MU0)).toBeCloseTo(thin / MU, 6);
    expect(litFactor(4, MU, MU0)).toBeCloseTo(MU0 / (MU + MU0), 6);
    expect(unlitFactor(4, MU, MU0)).toBeLessThan(1e-4);
  });

  it('la face non éclairée est la plus claire à une épaisseur intermédiaire (la division de Cassini)', () => {
    const cassini = unlitFactor(0.1, MU, MU0);
    expect(cassini).toBeGreaterThan(unlitFactor(0.005, MU, MU0) * 2);
    expect(cassini).toBeGreaterThan(unlitFactor(2, MU, MU0) * 20);
  });

  it('reste continue quand l’observateur est à la hauteur du Soleil', () => {
    expect(unlitFactor(0.3, MU, MU)).toBeCloseTo(
      unlitFactor(0.3, MU, MU * 1.0001),
      4
    );
    expect(unlitFactor(0.3, MU, MU)).toBeGreaterThan(0);
  });

  it('assombrit l’anneau quand l’angle de phase grandit', () => {
    const at = (phaseDeg: number): number =>
      denseRingIoverF(0.6, 1, { phaseDeg, mu: MU, mu0: MU0, lit: true });
    expect(at(6)).toBeGreaterThan(at(60));
    expect(at(60)).toBeGreaterThan(at(150));
    expect(
      denseRingIoverF(0.6, 0, { phaseDeg: 6, mu: MU, mu0: MU0, lit: true })
    ).toBeCloseTo(0, 12);
  });

  it('cache d’autant plus qu’on le regarde de biais', () => {
    expect(slantOpacity(0.5, 1)).toBeCloseTo(1 - Math.exp(-0.5), 9);
    expect(slantOpacity(0.5, 0.1)).toBeGreaterThan(0.99);
    expect(slantOpacity(0, 0.1)).toBeCloseTo(0, 12);
  });
});

describe('profil radial', () => {
  const file = {
    firstKm: 1000,
    stepKm: 10,
    samples: 4,
    transmission: btoa(String.fromCharCode(255, 128, 0, 255)),
  };

  it('se lit au pas du fichier, vide en dehors', () => {
    const profile = decodeProfile(file);
    expect(tauAt(profile, 1000)).toBeCloseTo(0, 12);
    expect(tauAt(profile, 1012)).toBeCloseTo(-Math.log(128 / 255), 9);
    expect(tauAt(profile, 1020)).toBeGreaterThan(5);
    expect(tauAt(profile, 900)).toBe(0);
    expect(tauAt(profile, 5000)).toBe(0);
    expect(() => decodeProfile({ ...file, samples: 5 })).toThrow('4 pas');
  });

  it('se réduit en moyennant la transmission, centré sur les pas réunis', () => {
    const coarse = coarsenProfile(decodeProfile(file), 2);
    expect([...coarse.transmission]).toEqual([192, 128]);
    expect(coarse).toMatchObject({ firstKm: 1005, stepKm: 20 });
  });

  it('garde un anneau presque transparent, qu’un octet seul arrondirait d’un tiers', () => {
    const span = { innerKm: 100, outerKm: 200 };
    const bands = [
      { innerKm: 110, outerKm: 120, tau: 0.004 },
      { innerKm: 150, outerKm: 190, tau: 0.003 },
    ];
    const fine = bandedProfile(span, 1, bands, 64);
    for (const { innerKm, outerKm, tau } of bands)
      for (const km of [innerKm + 1, outerKm - 1])
        expect(Math.abs(tauAt(fine, km) / tau - 1)).toBeLessThan(0.02);
    expect(tauAt(fine, 135)).toBeCloseTo(0, 12);
    expect(tauAt(coarsenProfile(fine, 2), 170)).toBeCloseTo(0.003, 4);
    const plain = bandedProfile(span, 1, bands, 1);
    expect(tauAt(plain, 170) / 0.003).toBeGreaterThan(1.3);
  });
});

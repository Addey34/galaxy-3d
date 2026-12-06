import { describe, expect, it } from 'vitest';
import table from '@/config/ringPhaseJupiterMain.json';
import {
  CONSTRAINED_THETA_DEG,
  MU_FLOOR,
  dataRegime,
  ringIoverF,
  scatteringAngleDeg,
  shaderLut,
  varpiPAt,
} from './ringScattering';

const tau = table.parameters.normalOpticalDepth.published;

describe('diffusion de la poussière d’un anneau (Brooks et al. 2004)', () => {
  it('la table retrouve la profondeur optique publiée (7,2e-6) à 1 % : le code de Mie et l’intégration concordent avec l’article', () => {
    expect(table.parameters.normalOpticalDepth.computed / tau).toBeGreaterThan(
      0.99
    );
    expect(table.parameters.normalOpticalDepth.computed / tau).toBeLessThan(
      1.01
    );
  });

  it('le lobe de diffraction : varpi0 P décroît de plusieurs ordres de grandeur de 0,3 à 30 degrés', () => {
    const v = table.varpiP;
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeLessThan(v[i - 1]!);
    expect(v[0]! / v[v.length - 1]!).toBeGreaterThan(1e4);
  });

  it('interpolation : exacte aux noeuds, monotone entre eux, nulle hors table', () => {
    const a = table.scatteringAngleDeg;
    expect(varpiPAt(table, a[10]!)).toBeCloseTo(table.varpiP[10]!, 6);
    const mid = Math.sqrt(a[10]! * a[11]!);
    const v = varpiPAt(table, mid)!;
    expect(v).toBeLessThan(table.varpiP[10]!);
    expect(v).toBeGreaterThan(table.varpiP[11]!);
    expect(varpiPAt(table, 0.1)).toBeNull();
    expect(varpiPAt(table, 31)).toBeNull();
    expect(varpiPAt(table, NaN)).toBeNull();
  });

  it('régimes : contraint par les données (1,4 à 6,2°), modèle seul ailleurs dans la table, dehors au-delà', () => {
    expect(CONSTRAINED_THETA_DEG).toEqual([1.4, 6.2]);
    expect(dataRegime(table, 3)).toBe('constrained');
    expect(dataRegime(table, 10)).toBe('model');
    expect(dataRegime(table, 0.5)).toBe('model');
    expect(dataRegime(table, 45)).toBe('outside');
  });

  it('I/F = varpi0 P tau / (4 mu) : à 2 degrés et 3 degrés d’ouverture, de l’ordre de 1e-3 (jamais visible sans aide)', () => {
    const mu = Math.sin((3 * Math.PI) / 180);
    const iof = ringIoverF(table, tau, 2, mu)!;
    expect(iof).toBeCloseTo((varpiPAt(table, 2)! * tau) / (4 * mu), 12);
    expect(iof).toBeGreaterThan(1e-4);
    expect(iof).toBeLessThan(1e-2);
    // De face, au même angle de diffusion, beaucoup plus faible (le trajet à travers l'anneau est 1/mu fois plus court).
    expect(ringIoverF(table, tau, 2, 1)!).toBeLessThan(iof / 10);
    expect(ringIoverF(table, tau, 45, mu)).toBeNull();
  });

  it('mu est plafonné par l’épaisseur : vue par la tranche, I/F ne diverge pas', () => {
    expect(MU_FLOOR).toBeCloseTo(80 / 6700, 12);
    expect(ringIoverF(table, tau, 2, 0)).toBe(
      ringIoverF(table, tau, 2, MU_FLOOR)
    );
    expect(Number.isFinite(ringIoverF(table, tau, 2, 0)!)).toBe(true);
  });

  it('angle de diffusion : 0 quand la caméra est du côté opposé au Soleil, 180 quand elle le regarde de dos', () => {
    expect(scatteringAngleDeg([1, 0, 0], [-1, 0, 0])).toBeCloseTo(0, 6);
    expect(scatteringAngleDeg([1, 0, 0], [1, 0, 0])).toBeCloseTo(180, 6);
    expect(scatteringAngleDeg([1, 0, 0], [0, 1, 0])).toBeCloseTo(90, 6);
  });

  it('table du nuanceur : 64 valeurs de log10 régulièrement espacées en ln(theta), cohérentes avec l’interpolation', () => {
    const lut = shaderLut(table, 64);
    expect(lut).toHaveLength(64);
    const first = table.scatteringAngleDeg[0]!;
    const last = table.scatteringAngleDeg[table.scatteringAngleDeg.length - 1]!;
    expect(lut[0]).toBeCloseTo(Math.log10(table.varpiP[0]!), 5);
    expect(lut[63]).toBeCloseTo(Math.log10(table.varpiP[95]!), 4);
    const k = 20;
    const theta = first * (last / first) ** (k / 63);
    expect(10 ** lut[k]!).toBeCloseTo(varpiPAt(table, theta)!, 3);
  });
});

import { describe, expect, it } from 'vitest';
import { mie, mieTerms } from './mie';

/**
 * Témoins de Bohren et Huffman 1983 / van de Hulst : valeurs publiées d'efficacités de Mie.
 *  - m = 1,5, x = 1 (sans absorption) : Qext = Qsca = 0,2151 (tableau de van de Hulst 1957).
 *  - Sphère parfaitement transparente de grande taille : Qext tend vers 2 (paradoxe d'extinction).
 *  - Rayleigh : Qsca ~ (8/3) x^4 |(m²-1)/(m²+2)|² pour x << 1.
 */
describe('diffusion de Mie (BHMIE)', () => {
  it('m = 1,5, x = 1 : Qext = Qsca = 0,215 (sans absorption)', () => {
    const r = mie(1, 1.5, 0, [1]);
    expect(r.qext).toBeCloseTo(0.2151, 3);
    expect(r.qsca).toBeCloseTo(r.qext, 8);
  });
  it('sans absorption, extinction et diffusion sont égales, avec absorption Qext > Qsca', () => {
    const t = mie(5, 1.33, 0, [1]);
    expect(t.qext).toBeCloseTo(t.qsca, 8);
    const a = mie(5, 1.5, 0.01, [1]);
    expect(a.qext).toBeGreaterThan(a.qsca);
  });
  it('régime de Rayleigh : x = 0,01', () => {
    const x = 0.01;
    const m = 1.5;
    const k = (m * m - 1) / (m * m + 2);
    const r = mie(x, m, 0, [1]);
    expect(r.qsca / ((8 / 3) * x ** 4 * k * k)).toBeCloseTo(1, 3);
  });
  it('grande taille : Qext tend vers 2 (x = 1000, m = 1,5 - 0,01i)', () => {
    const r = mie(1000, 1.5, 0.01, [1]);
    expect(r.qext).toBeGreaterThan(1.95);
    expect(r.qext).toBeLessThan(2.15);
  });
  it('lobe de diffraction : le vers-l’avant domine de plusieurs ordres de grandeur pour x = 100', () => {
    const forward = mie(100, 1.5, 0.01, [
      1,
      Math.cos((2 * Math.PI) / 180),
      0,
      -1,
    ]);
    expect(forward.s11[0]!).toBeGreaterThan(forward.s11[2]! * 1e3);
    expect(forward.s11[1]!).toBeGreaterThan(forward.s11[2]!);
    expect(forward.s11[3]!).toBeLessThan(forward.s11[0]!);
  });
  it('théorème optique : Qext = 4 Re S(0) / x², donc S11(0) >= (x² Qext / 4)²', () => {
    const x = 50;
    const r = mie(x, 1.5, 0.01, [1]);
    const ratio = r.s11[0]! / ((x * x * r.qext) / 4) ** 2;
    // |S(0)|² = (Re S)² + (Im S)² : au moins le carré de la partie réelle, et du même ordre.
    expect(ratio).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(ratio).toBeLessThan(1.5);
  });
  it('nombre de termes de Wiscombe', () => {
    expect(mieTerms(1)).toBe(7);
    expect(mieTerms(1000)).toBeGreaterThan(1040);
    expect(() => mie(0, 1.5, 0, [1])).toThrow();
  });
});

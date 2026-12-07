import { describe, expect, it } from 'vitest';
// @ts-expect-error module .mjs sans déclaration de types
import { classifyDarkRegions } from '../../scripts/lib/dark-regions.mjs';

/**
 * LACUNE OU OMBRE ? (GAL-SURFACE-DEPTH-001, AC2) : un zéro entouré de terrain éclairé est une lacune (comblée) ; un zéro
 * entouré de pixels sombres est une OMBRE (conservée) ; une valeur de 1 à 3 n'est pas un noyau nul retenu comme lacune
 * quand son voisinage est sombre. Le mécanisme est celui de l'importeur (`keepShadows`).
 */
const W = 40;
const H = 40;
const field = (bg: number): Uint8Array => new Uint8Array(W * H).fill(bg);
const put = (img: Uint8Array, x0: number, y0: number, s: number, v: number) => {
  for (let y = y0; y < y0 + s; y++)
    for (let x = x0; x < x0 + s; x++) img[y * W + x] = v;
};
const classify = (img: Uint8Array) =>
  classifyDarkRegions(img, W, H) as {
    gap: Uint8Array;
    gapComponents: number;
    shadowComponents: number;
    gapPixels: number;
    shadowPixels: number;
  };

describe('régions sombres d’une mosaïque', () => {
  it('un trou nul dans un terrain clair est une lacune, comblée', () => {
    const img = field(140);
    put(img, 10, 10, 4, 0);
    const c = classify(img);
    expect(c.gapComponents).toBe(1);
    expect(c.shadowComponents).toBe(0);
    expect(c.gap[11 * W + 11]).toBe(1);
  });

  it('un noyau nul dans une pénombre sombre est une ombre, CONSERVÉE', () => {
    const img = field(140);
    put(img, 8, 8, 12, 12); // pénombre
    put(img, 12, 12, 4, 0); // noyau nul
    const c = classify(img);
    expect(c.gapComponents).toBe(0);
    expect(c.shadowComponents).toBe(1);
    expect(c.gap.some((v) => v === 1)).toBe(false);
  });

  it('une donnée sombre non nulle (valeur 4 à 8) n’est jamais prise pour une lacune', () => {
    const img = field(140);
    put(img, 10, 10, 6, 6);
    const c = classify(img);
    expect(c.gapComponents + c.shadowComponents).toBe(0);
  });

  it('une image entièrement nulle (anneau vide) est une lacune', () => {
    const c = classify(field(0));
    expect(c.gapComponents).toBe(1);
    expect(c.gapPixels).toBe(W * H);
  });

  it('FALSIFICATION : sans le critère de voisinage (anneau maximal infini), une ombre serait comblée', () => {
    const img = field(140);
    put(img, 8, 8, 12, 12);
    put(img, 12, 12, 4, 0);
    const lax = classifyDarkRegions(img, W, H, { ringMax: -1 }) as {
      gapComponents: number;
    };
    expect(lax.gapComponents).toBe(1);
  });
});

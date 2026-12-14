import { describe, expect, it } from 'vitest';
import { SUN_ONLY_METALNESS_CAP, sunOnlyMetalness } from './craftPresentation';

/**
 * La `metalness` sous la seule lumière du Soleil (GAL-SPACECRAFT-TARGET-EXCELLENCE-001). Le plafond est une aide à
 * la lecture mesurée ; ce qui compte ici est sa forme : il ne monte jamais une valeur, ne touche pas ce qui est déjà
 * sous le plafond, et rend toujours un nombre utilisable.
 */
describe('sunOnlyMetalness', () => {
  it('plafonne un métal franc au plafond mesuré', () => {
    expect(sunOnlyMetalness(1)).toBe(SUN_ONLY_METALNESS_CAP);
    expect(sunOnlyMetalness(0.5)).toBe(SUN_ONLY_METALNESS_CAP);
  });

  it('ne change pas un matériau qui est déjà sous le plafond, et ne monte jamais une valeur', () => {
    expect(sunOnlyMetalness(0)).toBe(0);
    expect(sunOnlyMetalness(0.2)).toBe(0.2);
    for (const declared of [0, 0.1, 0.35, 0.36, 0.9, 1])
      expect(sunOnlyMetalness(declared)).toBeLessThanOrEqual(declared);
  });

  it('rend toujours un nombre dans [0, plafond], même pour une valeur absurde', () => {
    for (const declared of [-3, Number.NaN, Number.POSITIVE_INFINITY, 7]) {
      const value = sunOnlyMetalness(declared);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(SUN_ONLY_METALNESS_CAP);
    }
  });

  it('le plafond garde une part de métal (ni 0 ni 1) : c’est un compromis de lecture, pas une suppression', () => {
    expect(SUN_ONLY_METALNESS_CAP).toBeGreaterThan(0);
    expect(SUN_ONLY_METALNESS_CAP).toBeLessThan(0.6);
  });
});

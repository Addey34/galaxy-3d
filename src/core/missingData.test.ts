import { describe, expect, it } from 'vitest';
import {
  MISSING_BLACK_LINEAR,
  MISSING_BLACK_SRGB,
  MISSING_DATA_GLSL,
  NOTHING_MISSING,
} from './missingData';

/** Décodage sRGB, celui du GPU (IEC 61966-2-1). */
const linear = (srgb: number): number => {
  const c = srgb / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

describe('missingData : le noir d’une image quotidienne est une absence', () => {
  it('le seuil linéaire est bien le seuil sRGB annoncé : 8 est absent, 9 est du sol', () => {
    expect(linear(MISSING_BLACK_SRGB)).toBeLessThanOrEqual(
      MISSING_BLACK_LINEAR * (1 + 1e-12)
    );
    expect(linear(MISSING_BLACK_SRGB + 1)).toBeGreaterThan(
      MISSING_BLACK_LINEAR
    );
  });

  it('un jeu sans absence déclarée n’en a aucune, pas même un noir parfait', () => {
    expect(linear(0)).toBeGreaterThan(NOTHING_MISSING);
  });

  it('garde l’eau dégagée de VIIRS, dont le canal le plus fort vaut 35', () => {
    expect(linear(35)).toBeGreaterThan(MISSING_BLACK_LINEAR);
  });

  it('juge le plus grand canal, et abandonne le fragment (un carreau opaque ignore son alpha)', () => {
    expect(MISSING_DATA_GLSL).toContain(
      'max( sampledDiffuseColor.r, max( sampledDiffuseColor.g, sampledDiffuseColor.b ) ) <= uMissingBlack ) discard;'
    );
    expect(MISSING_DATA_GLSL).not.toContain('diffuseColor.a');
  });
});

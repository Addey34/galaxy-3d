import { describe, expect, it } from 'vitest';
import {
  DISPLAY_LUMINANCE_PER_ALBEDO,
  meanLinearLuminance,
} from './displayAlbedo';
import { linearTint, measuredTint } from './measuredColour';

const SUN = { bv: 0.653, vr: 0.352 };
const channels = (c: number): number[] => [c >> 16, (c >> 8) & 255, c & 255];

describe('teinte mesurée depuis deux indices de couleur', () => {
  it('un corps de la couleur du Soleil est un gris parfait', () => {
    for (const v of linearTint(SUN, SUN)) expect(v).toBeCloseTo(1, 2);
    const [r, g, b] = channels(measuredTint(SUN, SUN, 0.2));
    expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThanOrEqual(1);
  });

  it('un indice plus grand rougit, un indice plus petit bleuit', () => {
    const [r, g, b] = linearTint({ bv: 1.17, vr: 0.73 }, SUN);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    const [r2, , b2] = linearTint({ bv: 0.55, vr: 0.3 }, SUN);
    expect(b2).toBeGreaterThan(r2);
  });

  it('porte la luminance que la règle demande pour l’albédo', () => {
    for (const albedo of [0.05, 0.13, 0.32]) {
      const rgb = channels(measuredTint({ bv: 0.94, vr: 0.65 }, SUN, albedo));
      const luminance = meanLinearLuminance(rgb, 1, 1, 3, true);
      expect(
        luminance / (DISPLAY_LUMINANCE_PER_ALBEDO * albedo)
      ).toBeGreaterThan(0.97);
      expect(luminance / (DISPLAY_LUMINANCE_PER_ALBEDO * albedo)).toBeLessThan(
        1.03
      );
    }
  });

  it('ne sature jamais un canal : la teinte passe avant la clarté', () => {
    const c = channels(measuredTint({ bv: 0.82, vr: 0.49 }, SUN, 5));
    expect(Math.max(...c)).toBe(255);
    expect(c[2]!).toBeLessThan(c[0]!);
  });
});

import { describe, expect, it } from 'vitest';
import deepsky from '../../public/assets/sky/deepsky.json';
import {
  MOON_MEAN_APPARENT_ARCMIN,
  fovToFrameDeg,
  moonsAcross,
} from './deepSkyScale';

describe('deepSkyScale', () => {
  it('le diamètre lunaire moyen apparent vaut 31,08 minutes d arc', () => {
    expect(MOON_MEAN_APPARENT_ARCMIN).toBeCloseTo(31.08, 2);
  });

  it('Andromède (M 31) mesure plus de cinq lunes, la Lune même une lune', () => {
    const m31 = (deepsky.objects as unknown as [string, number | null][]).find(
      (o) => o[1] === 31
    ) as unknown as [
      string,
      number,
      string,
      string,
      string,
      number,
      number,
      number,
      number,
    ];
    expect(m31[0]).toBe('NGC 224');
    const n = moonsAcross(m31[8])!;
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThan(6.5);
    expect(moonsAcross(MOON_MEAN_APPARENT_ARCMIN)).toBeCloseTo(1, 12);
  });

  it('refuse une taille absente ou nulle', () => {
    expect(moonsAcross(null)).toBeNull();
    expect(moonsAcross(0)).toBeNull();
  });

  it('le champ cadre le grand axe avec la marge demandée et reste borné', () => {
    // 60 arcmin = 1° remplissant 60 % du côté court -> 1,667° en paysage.
    expect(fovToFrameDeg(60, 16 / 9)).toBeCloseTo(1 / 0.6, 6);
    // En portrait le côté court est horizontal : le champ vertical grandit d'autant.
    expect(fovToFrameDeg(60, 0.5)).toBeCloseTo(1 / 0.6 / 0.5, 6);
    expect(fovToFrameDeg(0.1, 1.6)).toBe(0.5);
    expect(fovToFrameDeg(5000, 1.6)).toBe(75);
  });
});

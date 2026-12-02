import { afterEach, describe, expect, it } from 'vitest';
import { setUnitSystem } from './units';
import {
  convertFallHeightM,
  convertForceN,
  convertObjectMass,
  convertSpeedForLab,
  fallHeightToMeters,
  objectMassToKg,
} from './labUnits';

afterEach(() => setUnitSystem('metric'));

/*
 * Les facteurs d'unité du laboratoire, vérifiés contre des équivalences écrites à la main : 1 N =
 * 0,2248 lbf, 1 m = 3,2808 ft, 1 kg = 2,2046 lb, 1 m/s = 2,2369 mph. Une inversion de facteur (diviser
 * au lieu de multiplier) sort de ces tolérances.
 */
describe('unités du laboratoire', () => {
  it('métrique : valeurs inchangées, km/s au-delà de 1 000 m/s', () => {
    setUnitSystem('metric');
    expect(convertForceN(687.4)).toEqual({ value: 687.4, unit: 'N' });
    expect(convertSpeedForLab(11_186)).toEqual({ value: 11.186, unit: 'km/s' });
    expect(convertSpeedForLab(14)).toEqual({ value: 14, unit: 'm/s' });
    expect(convertFallHeightM(10)).toEqual({ value: 10, unit: 'm' });
  });

  it('impérial : lbf, mph, ft, lb', () => {
    setUnitSystem('imperial');
    expect(convertForceN(100).value).toBeCloseTo(22.4809, 3);
    expect(convertForceN(100).unit).toBe('lbf');
    expect(convertSpeedForLab(10).value).toBeCloseTo(22.369, 2);
    expect(convertSpeedForLab(10).unit).toBe('mph');
    expect(convertFallHeightM(10).value).toBeCloseTo(32.808, 2);
    expect(convertObjectMass(70).value).toBeCloseTo(154.32, 1);
    expect(convertObjectMass(70).unit).toBe('lb');
  });

  it('les saisies reviennent en SI : aller-retour exact dans les deux systèmes', () => {
    for (const system of ['metric', 'imperial'] as const) {
      setUnitSystem(system);
      expect(objectMassToKg(convertObjectMass(70).value)).toBeCloseTo(70, 9);
      expect(fallHeightToMeters(convertFallHeightM(123).value)).toBeCloseTo(
        123,
        9
      );
    }
    setUnitSystem('imperial');
    // 154,32 lb valent 70 kg, et 32,808 ft valent 10 m : le sens de la conversion est le bon.
    expect(objectMassToKg(154.324)).toBeCloseTo(70, 2);
    expect(fallHeightToMeters(32.8084)).toBeCloseTo(10, 3);
  });
});

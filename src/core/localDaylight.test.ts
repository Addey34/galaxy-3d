import { describe, expect, it } from 'vitest';

import {
  daysUntilMorning,
  solarDayDays,
  sunAltitudeDeg,
} from './localDaylight';

const at = (latitudeDeg: number, longitudeDeg: number) => ({
  latitudeDeg,
  longitudeDeg,
});

describe('le jour et la nuit en un point', () => {
  it('au zénith, à l’horizon, sous les pieds', () => {
    expect(sunAltitudeDeg(at(10, 20), at(10, 20))).toBeCloseTo(90);
    expect(sunAltitudeDeg(at(0, 0), at(0, 90))).toBeCloseTo(0);
    expect(sunAltitudeDeg(at(-5, 170), at(5, -10))).toBeCloseTo(-90);
  });

  it('le jour solaire de la Lune et celui de Mars', () => {
    expect(solarDayDays(27.321661, 365.25636)).toBeCloseTo(29.5306, 3);
    expect(solarDayDays(1.02595676, 686.98)).toBeCloseTo(1.0274913, 5);
  });

  it('le matin vient quand le Soleil est à l’est, après l’attente annoncée', () => {
    const day = 29.53;
    for (const subsolar of [-170, -46, 0, 44, 46, 120]) {
      const wait = daysUntilMorning(at(0, 0), at(0, subsolar), day)!;
      expect(wait).toBeGreaterThanOrEqual(0);
      expect(wait).toBeLessThan(day);
      // Le point subsolaire recule vers l'ouest d'un tour par jour solaire.
      const then = subsolar - (wait / day) * 360;
      expect(((((then - 45) % 360) + 540) % 360) - 180).toBeCloseTo(0, 6);
    }
  });

  it('une rotation rétrograde a son matin de l’autre côté', () => {
    const day = -5.87;
    const wait = daysUntilMorning(at(0, 0), at(0, 180), day)!;
    const then = 180 + (wait / Math.abs(day)) * 360;
    expect(((((then + 45) % 360) + 540) % 360) - 180).toBeCloseTo(0, 6);
  });

  it('une nuit polaire ne promet pas de matin', () => {
    expect(daysUntilMorning(at(-88, 0), at(1.5, 0), 29.53)).toBeNull();
    expect(daysUntilMorning(at(-88, 0), at(-3, 0), 29.53)).not.toBeNull();
  });
});

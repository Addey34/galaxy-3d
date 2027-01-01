import { Body, Equator, Observer } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { orientationAt, solarDayOf } from '@/config/groundSky';
import {
  analemma,
  seasonStarts,
  sunAtClock,
  type AnalemmaDay,
} from './analemma';
import { EphemerisService } from './EphemerisService';
import { sunOverhead } from './groundSky';

/** LE HUIT DU SOLEIL (lot 61), confronté à ce que les almanachs publient pour la Terre et pour Mars. */
const DAY = 86_400_000;
const START = Date.parse('2027-01-01T12:00:00Z');
const service = new EphemerisService();

function yearOf(name: 'earth' | 'mars', count = 365): AnalemmaDay[] {
  const cfg = CELESTIAL_CONFIG.bodies[name]!;
  const year = cfg.realData!.orbitPeriodDays!;
  const day = solarDayOf(name, cfg, year, new Date(START))!;
  return analemma(
    (ms) => {
      const date = new Date(ms);
      const at = service.getHeliocentricAU(cfg.astroBody!, date);
      const axes = orientationAt(name, cfg, date)!;
      return sunOverhead(axes, { x: -at.x, y: -at.y, z: -at.z });
    },
    START,
    year * DAY,
    day * DAY,
    count
  );
}
const extremes = (days: readonly AnalemmaDay[]) => {
  const sorted = [...days].sort((a, b) => a.aheadMin - b.aheadMin);
  return { late: sorted[0]!, early: sorted.at(-1)! };
};
const earth = yearOf('earth');
const mars = yearOf('mars');

describe('le huit du Soleil', () => {
  it('Terre : en avance de 16 min 26 s vers le 3 novembre, en retard de 14 min 14 s vers le 11 février', () => {
    const { late, early } = extremes(earth);
    expect(early.aheadMin).toBeCloseTo(16.43, 0);
    expect(late.aheadMin).toBeCloseTo(-14.23, 0);
    expect(new Date(early.ms).toISOString().slice(0, 9)).toBe('2027-11-0');
    expect(new Date(late.ms).toISOString().slice(0, 9)).toBe('2027-02-1');
  });

  it('Mars : jusqu’à 51 minutes de retard et 40 d’avance (Allison et McEwen, 2000)', () => {
    const { late, early } = extremes(mars);
    expect(Math.abs(late.aheadMin + 51.1)).toBeLessThan(1);
    expect(Math.abs(early.aheadMin - 39.9)).toBeLessThan(1);
  });

  it('la dérive d’un jour arrondi ne se voit pas', () => {
    const wrong = analemma(
      (ms) => ({ lonDeg: (-360 * (ms - START)) / DAY, latDeg: 0 }),
      START,
      365 * DAY,
      DAY * 1.0005
    );
    for (const { aheadMin } of wrong) expect(aheadMin).toBeCloseTo(0, 6);
  });

  it('donne la hauteur du Soleil de midi qu’astronomy-engine calcule', () => {
    for (const day of [earth[0]!, earth[120]!, earth[300]!]) {
      const dec = Equator(
        Body.Sun,
        new Date(day.ms),
        new Observer(0, 0, 0),
        true,
        true
      ).dec;
      expect(day.latDeg).toBeCloseTo(dec, 1);
      const noon = sunAtClock({ aheadMin: 0, latDeg: day.latDeg }, 48.86, 12);
      expect(noon.altDeg).toBeCloseTo(90 - 48.86 + dec, 1);
      expect(noon.azDeg).toBeCloseTo(180, 6);
    }
  });

  it('un Soleil en avance est déjà passé à l’ouest ; le matin il est à l’est', () => {
    expect(
      sunAtClock({ aheadMin: 16, latDeg: 0 }, 45, 12).azDeg
    ).toBeGreaterThan(180);
    expect(sunAtClock({ aheadMin: 0, latDeg: 0 }, 45, 6)).toMatchObject({
      azDeg: 90,
    });
    expect(sunAtClock({ aheadMin: 0, latDeg: 0 }, -45, 12).azDeg).toBeCloseTo(
      0,
      6
    );
  });

  it('range les saisons du nord à leurs dates', () => {
    const at = seasonStarts(earth);
    const day = (i: number): string =>
      new Date(earth[i]!.ms).toISOString().slice(5, 10);
    expect(day(at.spring)).toBe('03-20');
    expect(day(at.summer) >= '06-20' && day(at.summer) <= '06-22').toBe(true);
    expect(day(at.autumn) >= '09-22' && day(at.autumn) <= '09-23').toBe(true);
    expect(day(at.winter) >= '12-20' && day(at.winter) <= '12-23').toBe(true);
  });

  it('a la hauteur que donne l’axe de chaque monde', () => {
    const tall = (days: readonly AnalemmaDay[]): number => {
      const { summer, winter } = seasonStarts(days);
      return days[summer]!.latDeg - days[winter]!.latDeg;
    };
    expect(tall(earth)).toBeCloseTo(2 * 23.44, 1);
    expect(Math.abs(tall(mars) - 2 * 25.19)).toBeLessThan(0.2);
  });
});

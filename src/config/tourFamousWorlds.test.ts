import { describe, expect, it } from 'vitest';
import { EphemerisService } from '@/core/EphemerisService';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { OrbitalElementsService } from '@/core/OrbitalElementsService';
import { AU_KM } from '@/core/satellites';
import type { TourStep } from '@/core/tourEngine';
import { flattenBodies } from './catalog';
import { CELESTIAL_CONFIG } from './bodies';
import { impactPointsOf } from './landingSites';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES CINQ VISITES DU LOT 16 (2026-12-31) : grands astéroïdes, géocroiseurs, comètes, mondes d'au-delà de Neptune et impacts sur la Lune.
 * Chaque distance d'une légende est relue dans les positions livrées, à la date de la scène, dans les quatre langues.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const service = horizonsServiceFromDisk();
const catalogue = flattenBodies(CELESTIAL_CONFIG);
const steps = (id: string): readonly TourStep[] =>
  TOUR_SCRIPTS.find((s) => s.id === id)!.steps;

function captionOf(id: string, rank: number) {
  const all = steps(id).flatMap((step, index) =>
    step.kind === 'caption' ? [{ step, index }] : []
  );
  const { step, index } = all[rank - 1]!;
  return { text: step.text, date: sceneDateAt(steps(id), index)! };
}
function says(id: string, rank: number, pattern: RegExp): void {
  const { text } = captionOf(id, rank);
  for (const locale of LOCALES)
    expect(text[locale], `${id} ${rank} ${locale}`).toMatch(pattern);
}
/** Distance en km ; le Soleil est l'origine des positions. */
function km(body: string, centre: string, date: Date): number {
  const here = service.getHeliocentricAU(body, date)!.clone();
  if (centre !== 'sun') here.sub(service.getCentreAU(centre, date)!);
  return here.length() * AU_KM;
}
/** Le jour où la distance est la plus petite, à un jour près. */
function closest(body: string, centre: string, from: string, to: string) {
  let best = { at: 0, km: Infinity };
  for (let at = Date.parse(from); at <= Date.parse(to); at += 21_600_000) {
    const d = km(body, centre, new Date(at));
    if (d < best.km) best = { at, km: d };
  }
  return best;
}
const DAY = 86_400_000;

describe('les distances dites sont celles des positions livrées', () => {
  it.each([
    ['near-earth-neighbours', 1, 'apollo', 'earth', 1],
    ['near-earth-neighbours', 2, 'icarus', 'earth', 2],
    ['near-earth-neighbours', 4, 'golevka', 'earth', 1],
    ['near-earth-neighbours', 5, 'moshup', 'earth', 1],
    ['naked-eye-comets', 1, 'swift-tuttle', 'sun', 0],
    ['naked-eye-comets', 2, 'hyakutake', 'earth', 1],
    ['naked-eye-comets', 3, 'holmes', 'sun', 0],
    ['naked-eye-comets', 4, 'neowise', 'earth', 0],
  ] as const)(
    '%s, légende %i : %s, en millions de km',
    (id, rank, body, centre, digits) => {
      const { date } = captionOf(id, rank);
      says(id, rank, numberPattern(km(body, centre, date) / 1e6, digits));
    }
  );

  it.each([
    [1, 'huya'],
    [6, 'leleakuhonua'],
  ] as const)(
    'beyond-neptune, légende %i : %s, en distances Terre-Soleil',
    (rank, body) => {
      const { date } = captionOf('beyond-neptune', rank);
      says(
        'beyond-neptune',
        rank,
        numberPattern(km(body, 'sun', date) / AU_KM, 1)
      );
    }
  );
});

describe('« au plus près » l’est vraiment', () => {
  it.each([
    ['near-earth-neighbours', 1, 'apollo', 'earth'],
    ['near-earth-neighbours', 2, 'icarus', 'earth'],
    ['near-earth-neighbours', 5, 'moshup', 'earth'],
    ['naked-eye-comets', 1, 'swift-tuttle', 'sun'],
    ['naked-eye-comets', 2, 'hyakutake', 'earth'],
    ['naked-eye-comets', 4, 'neowise', 'earth'],
    ['naked-eye-comets', 5, 'tempel-tuttle', 'sun'],
  ] as const)('%s, légende %i : %s et %s', (id, rank, body, centre) => {
    const { date } = captionOf(id, rank);
    const at = date.getTime();
    const iso = (t: number) => new Date(t).toISOString();
    const best = closest(body, centre, iso(at - 60 * DAY), iso(at + 60 * DAY));
    expect(Math.abs(best.at - at)).toBeLessThan(DAY);
  });

  it('Icare a frôlé le Soleil six semaines plus tôt, à moins d’un cinquième de notre distance', () => {
    const { date } = captionOf('near-earth-neighbours', 2);
    const best = closest('icarus', 'sun', '1968-03-01', '1968-06-14');
    expect(best.km / AU_KM).toBeLessThan(0.2);
    expect((date.getTime() - best.at) / (7 * DAY)).toBeCloseTo(6, 0);
  });

  it('NEOWISE était à l’intérieur de l’orbite de Mercure trois semaines plus tôt', () => {
    const { date } = captionOf('naked-eye-comets', 4);
    const before = new Date(date.getTime() - 21 * DAY);
    expect(km('neowise', 'sun', before) / AU_KM).toBeLessThan(0.3075);
  });

  it('Leleākūhonua s’approche du Soleil jusqu’en 2078', () => {
    const best = closest('leleakuhonua', 'sun', '2070-01-01', '2086-01-01');
    expect(new Date(best.at).getUTCFullYear()).toBe(2078);
    says('beyond-neptune', 6, /2078/);
  });
});

describe('ce que les légendes racontent tient aux données', () => {
  it('2024 YR4 passe à environ 23 000 km du centre de la Lune, au plus près à cette minute', () => {
    const { date } = captionOf('near-earth-neighbours', 6);
    const here = km('2024-yr4', 'moon', date);
    expect(Math.round(here / 1000)).toBe(23);
    says('near-earth-neighbours', 6, numberPattern(23_000, 0));
    for (const minutes of [-10, 10])
      expect(
        km('2024-yr4', 'moon', new Date(date.getTime() + minutes * 60_000))
      ).toBeGreaterThan(here);
  });

  it('l’année de Cruithne dure 364 jours', () => {
    const a = catalogue.get('cruithne')!.orbitalElements!.semiMajorAxisAU;
    expect(Math.round(365.25636 * a ** 1.5)).toBe(364);
    says('near-earth-neighbours', 3, numberPattern(364, 0));
  });

  it('Huya est plus près du Soleil que Neptune', () => {
    const { date } = captionOf('beyond-neptune', 1);
    const neptune = new EphemerisService().getHeliocentricAU(
      catalogue.get('neptune')!.astroBody!,
      date
    );
    expect(km('huya', 'sun', date) / AU_KM).toBeLessThan(neptune.length());
  });

  it.each([
    [2, 'huya', 'huya-moon', 24, 1900],
    [5, 'gkunhomdima', 'goe-hu', null, 6000],
  ] as const)(
    'beyond-neptune, légende %i : %s et sa lune',
    (rank, body, moon, times, distance) => {
      const { date } = captionOf('beyond-neptune', rank);
      const orbit = catalogue.get(moon)!.relativeOrbitalElements!;
      const apartKm =
        new OrbitalElementsService().getHeliocentricAU(orbit, date).length() *
        AU_KM;
      says('beyond-neptune', rank, numberPattern(distance, 0));
      expect(Math.abs(apartKm - distance) / distance).toBeLessThan(0.05);
      if (times === null) return;
      const radius = catalogue.get(body)!.realData!.radiusKm!;
      const degrees = (2 * Math.asin(radius / apartKm) * 180) / Math.PI;
      expect(Math.round(degrees / 0.518)).toBe(times);
    }
  );

  it('les vitesses et les lieux de chute : Ranger 7 à 25 minutes, Ranger 9 à huit', () => {
    const minutes = (rank: number, impact: string) =>
      (Date.parse(impact) - captionOf('moon-impacts', rank).date.getTime()) /
      60_000;
    // NSSDCA 1964-041A et 1965-023A : 13:25:48,82 et 14:08:19,994 UT.
    expect(Math.floor(minutes(1, '1964-07-31T13:25:48.820Z'))).toBe(25);
    expect(Math.floor(minutes(2, '1965-03-24T14:08:19.994Z'))).toBe(8);
    const saturns = impactPointsOf('moon').filter((s) => /S-IVB/.test(s.name));
    expect(saturns).toHaveLength(5);
  });
});

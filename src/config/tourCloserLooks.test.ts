import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import type { TourStep } from '@/core/tourEngine';
import { flattenBodies } from './catalog';
import { CELESTIAL_CONFIG } from './bodies';
import { numberPattern, sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES SIX VISITES DU LOT 25 (2026-12-31) : Mercure et Titan de près, Ryugu, la comète tombée sur Jupiter, les comètes qui frôlent une
 * planète et sept observatoires de la Terre. Chaque distance est relue dans les positions livrées, à la date de la scène, et chaque largeur
 * dans le répertoire de l'UAI, dans les quatre langues.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const DAY = 86_400_000;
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
/** Le rang d'un extremum : plus près (`-1`) ou plus loin (`1`) que toute autre heure dans `hours` avant et après. */
function isExtreme(
  body: string,
  centre: string,
  date: Date,
  sign: 1 | -1,
  hours: number
): boolean {
  const here = km(body, centre, date) * sign;
  for (let h = 1; h <= hours; h++)
    for (const side of [-1, 1]) {
      const at = new Date(date.getTime() + side * h * 3_600_000);
      // Un millionième près : au plus loin de Jupiter, une comète bouge de quelques kilomètres en trois heures.
      if (km(body, centre, at) * sign > here + Math.abs(here) * 1e-6)
        return false;
    }
  return true;
}

describe('les distances dites sont celles des positions livrées', () => {
  it.each([
    [1, 'iue', 1, 5],
    [2, 'iso', 1, 11],
    [3, 'halca', 1, 2],
    [4, 'xmm-newton', 1, 23],
    [6, 'mms', 1, 40],
    [7, 'smile', 1, 24],
  ] as const)(
    'earth-observatories, légende %i : %s, au plus haut de son orbite, au km près',
    (rank, craft, sign, hours) => {
      const { date } = captionOf('earth-observatories', rank);
      says(
        'earth-observatories',
        rank,
        numberPattern(km(craft, 'earth', date), 0)
      );
      expect(isExtreme(craft, 'earth', date, sign, hours)).toBe(true);
    }
  );

  it('ISO au plus bas douze heures avant, XMM-Newton un jour après, SDO à la distance d’un jour', () => {
    const iso = captionOf('earth-observatories', 2).date.getTime();
    says(
      'earth-observatories',
      2,
      numberPattern(km('iso', 'earth', new Date(iso - DAY / 2)), 0)
    );
    const xmm = captionOf('earth-observatories', 4).date.getTime();
    says(
      'earth-observatories',
      4,
      numberPattern(km('xmm-newton', 'earth', new Date(xmm + DAY)), 0)
    );
    const sdo = km('sdo', 'earth', new Date(xmm));
    says(
      'earth-observatories',
      5,
      numberPattern(Math.round(sdo / 100) * 100, 0)
    );
  });

  it('IUE est regardé d’aussi loin qu’il l’était : le cadrage est sa vraie distance', () => {
    const fly = steps('earth-observatories').find((s) => s.kind === 'flyTo')!;
    const { date } = captionOf('earth-observatories', 1);
    const radii =
      km('iue', 'earth', date) / catalogue.get('earth')!.realData!.radiusKm!;
    expect('distanceRadii' in fly && fly.distanceRadii).toBeCloseTo(radii, 1);
  });

  it.each([
    [1, 'churyumov-gerasimenko', 'jupiter', 7.7, 1],
    [3, 'siding-spring', 'mars', 0.1405, 4],
    [5, 'wirtanen', 'earth', 11.6, 1],
  ] as const)(
    'comets-brushing-planets, légende %i : %s au plus près de %s',
    (rank, body, centre, millions, digits) => {
      const { date } = captionOf('comets-brushing-planets', rank);
      expect(km(body, centre, date) / 1e6).toBeCloseTo(millions, digits);
      expect(isExtreme(body, centre, date, -1, 48)).toBe(true);
      says(
        'comets-brushing-planets',
        rank,
        millions < 1
          ? numberPattern(millions * 1e6, 0)
          : numberPattern(millions, 1)
      );
    }
  );

  it('Wild 2 est passée plus près de Jupiter que Ganymède, et l’a frôlée ce soir-là', () => {
    const { date } = captionOf('comets-brushing-planets', 2);
    const here = km('wild-2', 'jupiter', date);
    says(
      'comets-brushing-planets',
      2,
      numberPattern(Math.round(here / 1e4) * 1e4, 0)
    );
    expect(isExtreme('wild-2', 'jupiter', date, -1, 48)).toBe(true);
    const moonsBeyond = ['io', 'europa', 'ganymede', 'callisto'].filter(
      (moon) => catalogue.get(moon)!.realData!.distanceAU! * AU_KM > here
    );
    expect(moonsBeyond).toEqual(['ganymede', 'callisto']);
  });

  it('Shoemaker-Levy 9 : son plus loin de Jupiter, puis moins d’une heure avant la chute', () => {
    const far = captionOf('shoemaker-levy-9', 2).date;
    says(
      'shoemaker-levy-9',
      2,
      numberPattern(km('shoemaker-levy-9', 'jupiter', far) / 1e6, 1)
    );
    expect(isExtreme('shoemaker-levy-9', 'jupiter', far, 1, 72)).toBe(true);
    const near = captionOf('shoemaker-levy-9', 5).date;
    const here = km('shoemaker-levy-9', 'jupiter', near);
    says('shoemaker-levy-9', 5, numberPattern(Math.round(here / 100) * 100, 0));
    const soon = new Date(near.getTime() + 3_000_000);
    expect(km('shoemaker-levy-9', 'jupiter', soon)).toBeLessThan(75_000);
    says(
      'shoemaker-levy-9',
      4,
      numberPattern(km('galileo', 'jupiter', near) / 1e6, 0)
    );
  });

  it('la lumière du premier choc a voyagé le temps que dit la dernière légende', () => {
    const { date } = captionOf('shoemaker-levy-9', 3);
    const minutes = km('shoemaker-levy-9', 'earth', date) / 299_792.458 / 60;
    says('shoemaker-levy-9', 7, numberPattern(minutes, 0));
  });
});

describe('les largeurs dites sont celles du répertoire de l’UAI', () => {
  it.each([
    ['mercury-up-close', 2, 'mercury', 'Sholem Aleichem'],
    ['mercury-up-close', 3, 'mercury', 'Kertész'],
    ['mercury-up-close', 4, 'mercury', 'Raditladi'],
    ['mercury-up-close', 5, 'mercury', 'Rachmaninoff'],
    ['titan-by-radar', 2, 'titan', 'Menrva'],
    ['titan-by-radar', 5, 'titan', 'Selk'],
    ['ryugu-stone-by-stone', 4, 'ryugu', 'Urashima'],
  ] as const)('%s, légende %i : %s, %s', (id, rank, body, place) => {
    const names = JSON.parse(
      readFileSync(`public/assets/gazetteer/${body}.json`, 'utf-8')
    ) as { name: string; diameterKm: number }[];
    const { diameterKm } = names.find((n) => n.name === place)!;
    says(
      id,
      rank,
      numberPattern(diameterKm < 1 ? diameterKm * 1000 : diameterKm, 0)
    );
  });
});

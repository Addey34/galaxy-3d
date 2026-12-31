import { readFileSync } from 'node:fs';
import {
  AngleBetween,
  Body,
  Elongation,
  GeoVector,
  Illumination,
  Observer,
  SearchLocalSolarEclipse,
} from 'astronomy-engine';
import { describe, expect, it, vi } from 'vitest';
import { findUpcomingAstronomicalEvents } from '@/core/astronomicalEvents';
import { earthNameIn } from '@/core/earthNames';
import { apparentWidth, totalitySeconds } from '@/core/eclipseStay';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import type { TourStep } from '@/core/tourEngine';
import { sceneDateAt } from './missionTestSupport';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES TROIS VISITES DE 2027 (lot 26, 2026-12-31) : la grande éclipse, les planètes, les sondes. Chaque date de scène est confrontée à
 * l'événement CALCULÉ, et chaque nombre dit est relu dans les mouvements calculés ou dans les trajectoires livrées, dans les quatre langues.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const MINUTE = 60_000;
const service = horizonsServiceFromDisk();
const stepsOf = (id: string): readonly TourStep[] =>
  TOUR_SCRIPTS.find((s) => s.id === id)!.steps;

function caption(id: string, rank: number) {
  const steps = stepsOf(id);
  const { step, index } = steps.flatMap((step, index) =>
    step.kind === 'caption' ? [{ step, index }] : []
  )[rank - 1]!;
  return { text: step.text, date: sceneDateAt(steps, index)! };
}
function says(id: string, rank: number, ...patterns: RegExp[]): void {
  const { text } = caption(id, rank);
  for (const locale of LOCALES)
    for (const pattern of patterns)
      expect(text[locale], `${id} ${rank} ${locale}`).toMatch(pattern);
}
function km(body: string, centre: string, date: Date): number {
  const here = service.getHeliocentricAU(body, date)!.clone();
  if (centre !== 'sun') here.sub(service.getCentreAU(centre, date)!);
  return here.length() * AU_KM;
}
const fromEarth = (body: Body, date: Date): number =>
  GeoVector(body, date, true).Length() * AU_KM;
const apart = (a: Body, b: Body, date: Date): number =>
  AngleBetween(GeoVector(a, date, true), GeoVector(b, date, true));
/** Un nombre et ses milliers, quel que soit le séparateur de la langue. */
const grouped = (n: number): RegExp =>
  new RegExp(
    String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '[ ,.\\u00a0\\u202f]?')
  );

const events = findUpcomingAstronomicalEvents(
  new Date('2027-01-01T00:00:00Z'),
  {
    count: 200,
    horizonDays: 365,
  }
);
const near = (kind: string, date: Date, body?: string) =>
  events.find(
    (e) =>
      e.kind === kind &&
      (body === undefined || e.body === body) &&
      Math.abs(e.date.getTime() - date.getTime()) < 5 * MINUTE
  );

describe('la grande éclipse du 2 août 2027', () => {
  const id = 'eclipse-2027';

  it('les deux éclipses sont celles que le calcul trouve, à leur maximum', () => {
    expect(near('solar-eclipse', caption(id, 3).date)?.eclipseKind).toBe(
      'total'
    );
    expect(near('solar-eclipse', caption(id, 5).date)?.eclipseKind).toBe(
      'annular'
    );
  });

  it('l’ombre est sur Gibraltar puis sur Benghazi aux heures dites', () => {
    const at = (rank: number, latitude: number, longitude: number) => {
      const { date } = caption(id, rank);
      const e = SearchLocalSolarEclipse(
        new Date('2027-08-01T00:00:00Z'),
        new Observer(latitude, longitude, 0)
      );
      expect(date.getTime()).toBeGreaterThan(
        e.total_begin!.time.date.getTime()
      );
      expect(date.getTime()).toBeLessThan(e.total_end!.time.date.getTime());
    };
    at(1, 36.014, -5.606);
    at(1, 35.7595, -5.834);
    at(2, 32.117, 20.067);
    at(3, 25.5, 33.2);
  });

  it('les durées dites sont celles de chaque ville', () => {
    const seconds = (rank: number, latitude: number, longitude: number) =>
      totalitySeconds(caption(id, rank).date, latitude, longitude);
    expect(seconds(1, 36.014, -5.606)).toBeGreaterThan(270); // Tarifa
    expect(seconds(1, 35.7595, -5.834)).toBeGreaterThan(270); // Tanger
    const cadiz = seconds(1, 36.527, -6.288);
    expect(cadiz).toBeGreaterThan(160);
    expect(cadiz).toBeLessThan(180);
    expect(seconds(2, 32.117, 20.067)).toBeGreaterThan(360); // Benghazi
    const partial = (latitude: number, longitude: number) =>
      SearchLocalSolarEclipse(
        new Date('2027-08-01T00:00:00Z'),
        new Observer(latitude, longitude, 0)
      );
    expect(partial(40.4168, -3.7038).kind).toBe('partial');
    expect(Math.round(partial(40.4168, -3.7038).obscuration * 100)).toBe(86);
    expect(partial(48.8566, 2.3522).obscuration).toBeCloseTo(0.5, 1);
    says(id, 1, /86/);
    says(id, 3, /6 min 23 s/, /2 min 18 s/, /2114/);
  });

  it('la Lune et le Soleil sont aux distances dites', () => {
    const { distanceKm: moon } = apparentWidth('moon', caption(id, 4).date);
    expect(Math.abs(moon - 357_375)).toBeLessThan(2);
    says(id, 4, grouped(357_375), /151[.,]8/);
    expect(
      apparentWidth('sun', caption(id, 4).date).distanceKm / 1e6
    ).toBeCloseTo(151.8, 1);
    expect(
      Math.abs(apparentWidth('moon', caption(id, 5).date).distanceKm - 402_696)
    ).toBeLessThan(2);
    says(id, 5, grouped(402_696));
  });
});

describe('le repère d’une ville de la Terre', () => {
  it('se lit dans la langue de l’interface', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(readFileSync('public/assets/earth-names/earth.json'))
      )
    );
    const { loadFormations } = await import('./placeObservations');
    const luxor = (await loadFormations('earth'))!.find(
      (f) => f.name === 'Luxor'
    )!;
    expect(LOCALES.map((l) => earthNameIn(luxor, l))).toEqual([
      'Luxor',
      'Louxor',
      'Lúxor',
      'Luxor',
    ]);
    vi.unstubAllGlobals();
  });
});

describe('les planètes à chercher en 2027', () => {
  const id = 'planets-2027';

  it('chaque date est celle de l’événement calculé', () => {
    for (const [rank, body] of [
      [2, 'jupiter'],
      [3, 'mars'],
      [4, 'saturn'],
    ] as const)
      expect(
        near('opposition', caption(id, rank).date, body),
        body
      ).toBeDefined();
    const venus = Elongation(Body.Venus, caption(id, 1).date);
    expect(venus.elongation.toFixed(0)).toBe('47');
    expect(venus.visibility).toBe('morning');
    for (const days of [-10, 10])
      expect(
        Elongation(
          Body.Venus,
          new Date(caption(id, 1).date.getTime() + days * 1440 * MINUTE)
        ).elongation
      ).toBeLessThan(venus.elongation);
    says(id, 1, /47°/);
    // Coupée en deux : la moitié du disque éclairée, à quelques centièmes.
    expect(
      Math.abs(
        Illumination(Body.Venus, caption(id, 1).date).phase_fraction - 0.5
      )
    ).toBeLessThan(0.04);
  });

  it('les distances dites sont celles du calcul', () => {
    const millions = (rank: number, body: Body) =>
      fromEarth(body, caption(id, rank).date) / 1e6;
    expect(millions(2, Body.Jupiter)).toBeCloseTo(652.4, 0);
    says(id, 2, /652/);
    expect(millions(3, Body.Mars)).toBeCloseTo(101.4, 1);
    expect(
      fromEarth(Body.Mars, new Date('2018-07-31T08:00:00Z')) / 1e6
    ).toBeCloseTo(57.6, 1);
    says(id, 3, /101[.,]4/, /57[.,]6/);
    expect(Math.round(millions(4, Body.Saturn))).toBe(1246);
    says(id, 4, grouped(1246), /13°/);
    expect(
      Math.round(Illumination(Body.Saturn, caption(id, 4).date).ring_tilt!)
    ).toBe(13);
    expect(Math.round(millions(5, Body.Venus))).toBe(218);
    expect(Math.round(millions(5, Body.Mars))).toBe(334);
    says(id, 5, /218/, /334/, /0[.,]3°/);
  });

  it('Vénus et Mars sont au plus près ce soir-là, et Jupiter est loin de Mars de moins de 30° en février', () => {
    const { date } = caption(id, 5);
    const here = apart(Body.Venus, Body.Mars, date);
    expect(here.toFixed(1)).toBe('0.3');
    for (const days of [-1, 1])
      expect(
        apart(
          Body.Venus,
          Body.Mars,
          new Date(date.getTime() + days * 1440 * MINUTE)
        )
      ).toBeGreaterThan(here);
    expect(Elongation(Body.Venus, date).visibility).toBe('evening');
    expect(apart(Body.Mars, Body.Jupiter, caption(id, 3).date)).toBeLessThan(
      30
    );
  });
});

describe('où vont les sondes en 2027', () => {
  const id = 'missions-2027';

  it('les distances dites sont celles des trajectoires livrées', () => {
    expect(Math.round(km('hera', 'earth', caption(id, 1).date) / 1e6)).toBe(
      177
    );
    says(id, 1, /177/);
    const apex = caption(id, 2).date;
    expect(Math.abs(km('osiris-rex', 'earth', apex) - 10_558)).toBeLessThan(2);
    expect(
      Math.abs(km('osiris-rex', 'earth', apex) - 6371 - 4200)
    ).toBeLessThan(50);
    says(id, 2, grouped(10_558), grouped(4200));
    const lucy = caption(id, 4).date;
    expect(Math.abs(km('lucy', 'eurybates', lucy) - 750)).toBeLessThan(2);
    expect(lucy.toISOString()).toMatch(/^2027-08-11T19:41/);
    says(id, 4, /750/, /19:41/);
  });

  it('BepiColombo vole entre les hauteurs dites pendant un tour', () => {
    const start = caption(id, 3).date.getTime();
    const heights = Array.from(
      { length: 300 },
      (_, i) =>
        km('bepicolombo', 'mercury', new Date(start + i * MINUTE)) - 2439.7
    );
    expect(Math.abs(Math.min(...heights) - 480)).toBeLessThan(15);
    expect(Math.abs(Math.max(...heights) - 1520)).toBeLessThan(15);
    says(id, 3, /480/, grouped(1520));
  });

  it('Voyager 1 est à la distance et au temps de lumière dits, cinquante ans après son départ', () => {
    const { date } = caption(id, 5);
    const distance = km('voyager1', 'earth', date);
    expect(distance / 1e9).toBeCloseTo(26.2, 1);
    expect(Math.round(distance / 299_792.458 / 60)).toBe(24 * 60 + 17);
    says(id, 5, /24 h 17 min/, /26[., ]2/);
    const launch = (craft: string) =>
      JSON.parse(
        readFileSync(`src/registry/spacecraft/${craft}.json`, 'utf-8')
      ) as object;
    expect(JSON.stringify(launch('voyager1'))).toContain('1977');
    expect(date.toISOString().slice(0, 10)).toBe('2027-09-05');
  });

  it('ESCAPADE Gold est tout près de Mars à la date dite, Blue deux jours plus tard', () => {
    const { date } = caption(id, 6);
    expect(km('escapade-gold', 'mars', date)).toBeLessThan(6000);
    expect(
      km('escapade-blue', 'mars', new Date('2027-09-09T00:30:00Z'))
    ).toBeLessThan(6000);
  });
});

import { describe, expect, it } from 'vitest';
import { messages } from '@/i18n/allDictionaries';
import TOUR from '@/registry/tours/great-storms.json';
import { CYCLONE_FILE as FILE } from '@/seo/cycloneFile';
import { cycloneEvents, cycloneLayer } from './earthEventLayers';
import {
  bestMoment,
  cycloneAt,
  cycloneCategory,
  cyclonesOn,
  decodeCyclone,
  HURRICANE_KNOTS,
  KMH_PER_KNOT,
  lifeDays,
  type Cyclone,
} from './cyclones';

const storms = FILE.storms.map(decodeCyclone);
const HOUR = 3_600_000;
const storm = (label: string): Cyclone =>
  storms.find(({ name, year }) => `${name} (${year})` === label)!;
/** Comme le panneau : en km/h, à cinq près. */
const kmh = (knots: number): number =>
  Math.round((knots * KMH_PER_KNOT) / 5) * 5;

describe('le relevé livré', () => {
  it('chaque tempête a atteint la force d’un ouragan, sur une route sans saut', () => {
    for (const { name, year, track, peakKnots, landKnots } of storms) {
      const label = `${name} ${year}`;
      expect(peakKnots, label).toBeGreaterThanOrEqual(HURRICANE_KNOTS);
      // Un maximum peut tomber entre deux points, à l'heure où elle touche terre.
      const drawn = Math.max(...track.map(({ knots }) => knots));
      expect(drawn <= peakKnots && peakKnots - drawn <= 25, label).toBe(true);
      expect(landKnots, label).toBeLessThanOrEqual(peakKnots);
      for (let i = 1; i < track.length; i++) {
        const [a, b] = [track[i - 1]!, track[i]!];
        expect(b.timeMs - a.timeMs, label).toBe(6 * HOUR);
        const km = Math.hypot(
          (b.latitudeDeg - a.latitudeDeg) * 111,
          (b.longitudeDeg - a.longitudeDeg) *
            111 *
            Math.cos((a.latitudeDeg * Math.PI) / 180)
        );
        // 1 000 km en six heures : aucune tempête ne va si vite ; un 180e méridien mal passé, si.
        expect(km, label).toBeLessThan(1000);
      }
    }
  });

  it('un nom ne désigne qu’une tempête', () => {
    const labels = cycloneEvents(FILE)
      .filter(({ cyclone }) => cyclone!.name)
      .map(({ label }) => label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toContain('Katrina (2005)');
  });
});

describe('où elle est', () => {
  const katrina = storm('Katrina (2005)');

  it('entre deux points, à mi-chemin ; avant et après, au bout de sa route', () => {
    const [a, b] = [katrina.track[3]!, katrina.track[4]!];
    const half = cycloneAt(katrina, a.timeMs + 3 * HOUR);
    expect(half.latitudeDeg).toBeCloseTo((a.latitudeDeg + b.latitudeDeg) / 2);
    expect(half.longitudeDeg).toBeCloseTo(
      (a.longitudeDeg + b.longitudeDeg) / 2
    );
    expect(cycloneAt(katrina, 0)).toBe(katrina.track[0]);
    expect(cycloneAt(katrina, Date.UTC(2030, 0, 1))).toBe(katrina.track.at(-1));
  });

  it('on la regarde de jour, au plus fort', () => {
    for (const { track, name } of storms) {
      const { timeMs, longitudeDeg } = bestMoment({ track });
      const hour = (((timeMs / HOUR + longitudeDeg / 15) % 24) + 24) % 24;
      if (track.length >= 4) expect(hour > 9 && hour < 16, name).toBe(true);
    }
    expect(new Date(bestMoment(katrina).timeMs).toISOString()).toBe(
      '2005-08-28T18:00:00.000Z'
    );
  });

  it('les catégories de Saffir-Simpson', () => {
    expect([63, 64, 83, 96, 113, 137, 185].map(cycloneCategory)).toEqual([
      0, 1, 2, 3, 4, 5, 5,
    ]);
  });
});

describe('la couche', () => {
  const layer = (ok: boolean) =>
    cycloneLayer((async () => ({
      ok,
      status: ok ? 200 : 503,
      json: async () => FILE,
    })) as unknown as typeof fetch);
  const NOW = new Date('2027-01-01T00:00:00Z');
  const { signal } = new AbortController();

  it('montre celles du jour, connaît toutes les autres', async () => {
    const one = layer(true);
    const { events, known } = await one.fetch(
      new Date('2005-08-28T18:00:00Z'),
      NOW,
      signal
    );
    expect(events.map(({ label }) => label)).toContain('Katrina (2005)');
    expect(events.length).toBeLessThan(8);
    expect(known).toHaveLength(storms.length);
    const before = await one.fetch(new Date('1990-01-01'), NOW, signal);
    expect(before.events).toHaveLength(0);
    // Jamais plus de tempêtes un même jour que de repères dessinés.
    let most = 0;
    for (let day = Date.UTC(2000, 0, 1); day < NOW.getTime(); day += 24 * HOUR)
      most = Math.max(most, cyclonesOn(storms, new Date(day)).length);
    expect(most).toBeLessThanOrEqual(one.maxMarkers);
  });

  it('un relevé qui n’arrive pas ne dessine rien', async () => {
    const { events, known } = await layer(false).fetch(NOW, NOW, signal);
    expect(events).toHaveLength(0);
    expect(known).toBeUndefined();
  });
});

describe('ce que la visite affirme', () => {
  const fr = (start: string): string =>
    TOUR.steps.find((s) => s.text?.fr.startsWith(start))!.text!.fr;
  const dayBefore = (c: Cyclone, timeMs: number): number =>
    cycloneAt(c, timeMs - 24 * HOUR).knots;

  it('chaque tempête nommée existe le jour où la visite s’y pose', () => {
    let date = 0;
    let dives = 0;
    for (const step of TOUR.steps) {
      if (step.date) date = Date.parse(step.date.$date);
      if (!step.dive) continue;
      dives++;
      const c = storm(step.dive);
      expect(cyclonesOn([c], new Date(date)), step.dive).toHaveLength(1);
      expect(bestMoment(c).timeMs, step.dive).toBe(date);
    }
    expect(dives).toBe(6 - 1);
  });

  it('cinq ouragans à la fois, et Norman qui a faibli', () => {
    const date = new Date('2018-09-10T15:00:00Z');
    const now = cyclonesOn(storms, date).map(
      (c) => [c.name, cycloneAt(c, date.getTime())] as const
    );
    const strong = now.filter(([, { knots }]) => knots >= HURRICANE_KNOTS);
    expect(strong.map(([name]) => name).sort()).toEqual([
      'Florence',
      'Helene',
      'Isaac',
      'Mangkhut',
      'Olivia',
    ]);
    const atlantic = strong.filter(
      ([, { longitudeDeg }]) => longitudeDeg > -80 && longitudeDeg < 0
    );
    expect(atlantic).toHaveLength(3);
    expect(Object.fromEntries(now)['Norman']!.knots).toBeLessThan(
      HURRICANE_KNOTS
    );
  });

  it('ses vents, ses records et ses distances sont ceux du relevé', () => {
    const katrina = storm('Katrina (2005)');
    const k = bestMoment(katrina);
    expect(fr('Katrina')).toContain(`${kmh(k.knots)} km/h`);
    expect(fr('Katrina')).toContain(
      `c’était ${kmh(dayBefore(katrina, k.timeMs))}`
    );
    expect(fr('Katrina')).toContain(
      `affaibli : ${kmh(katrina.landKnots)} km/h`
    );

    const patricia = storm('Patricia (2015)');
    expect(Math.max(...storms.map(({ peakKnots }) => peakKnots))).toBe(
      patricia.peakKnots
    );
    expect(fr('Patricia')).toContain(`${kmh(patricia.peakKnots)} km/h`);
    const gain = Math.max(
      ...patricia.track
        .slice(4)
        .map(({ knots }, i) => knots - patricia.track[i]!.knots)
    );
    expect(fr('Patricia')).toContain(`gagné ${kmh(gain)} km/h`);

    const haiyan = storm('Haiyan (2013)');
    const overLand = storms.map(({ landKnots }) => landKnots);
    expect(Math.max(...overLand)).toBe(haiyan.landKnots);
    expect(overLand.filter((knots) => knots === haiyan.landKnots)).toHaveLength(
      1
    );
    expect(fr('Haiyan')).toContain(`${kmh(haiyan.landKnots)} km/h`);

    const freddy = storm('Freddy (2023)');
    expect(Math.max(...storms.map(lifeDays))).toBe(lifeDays(freddy));
    expect(fr('Freddy')).toContain(`${Math.floor(lifeDays(freddy))} jours`);
    expect(bestMoment(freddy).latitudeDeg).toBeLessThan(0);

    const nearest = Math.min(
      ...storms.flatMap(({ track }) =>
        track
          .filter(({ knots }) => knots >= HURRICANE_KNOTS)
          .map(({ latitudeDeg }) => Math.abs(latitudeDeg))
      )
    );
    expect(bestMoment(storm('Vamei (2001)')).latitudeDeg).toBe(nearest);
    expect(nearest).toBe(1.5);
    expect(
      storms.filter(
        ({ track }) =>
          track.some(({ latitudeDeg }) => latitudeDeg < 0) &&
          track.some(({ latitudeDeg }) => latitudeDeg > 0)
      )
    ).toHaveLength(0);
    for (const count of ['1 246', '1246', '1,246', '1.246'])
      expect(JSON.stringify(TOUR.steps.at(-1))).toContain(count);
    expect(storms).toHaveLength(1246);
  });

  it('chaque appellation a sa phrase dans les quatre langues', () => {
    for (const dictionary of Object.values(messages))
      for (const key of ['hurricane', 'typhoon', 'cyclone', 'provisional'])
        expect(
          (dictionary as Record<string, string>)[`earthEvents.cyclones.${key}`]
        ).toBeTruthy();
  });
});

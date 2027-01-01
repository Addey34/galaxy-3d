import { describe, expect, it } from 'vitest';
import { messages } from '@/i18n/allDictionaries';
import TOUR from '@/registry/tours/earth-craters.json';
import { CRATER_FILE as FILE } from '@/seo/impactCraterFile';
import { craterLayer, CRATERS_PUBLISHED } from './earthEventLayers';
import {
  AGE_KINDS,
  craterRim,
  craterWeight,
  decodeCrater,
  ROCKS,
  type Crater,
} from './impactCraters';

const craters = FILE.craters.map(decodeCrater);
const named = (name: string): Crater => craters.find((c) => c.name === name)!;
const EARTH_KM = 6371;
const rad = Math.PI / 180;
const distanceKm = (a: readonly number[], b: readonly number[]): number =>
  2 *
  EARTH_KM *
  Math.asin(
    Math.sqrt(
      Math.sin(((a[0]! - b[0]!) * rad) / 2) ** 2 +
        Math.cos(a[0]! * rad) *
          Math.cos(b[0]! * rad) *
          Math.sin(((a[1]! - b[1]!) * rad) / 2) ** 2
    )
  );

describe('le relevé des cratères livré', () => {
  it('chaque ligne a un lieu, une taille, un âge lisible et un nom unique', () => {
    expect(craters).toHaveLength(200);
    expect(new Set(craters.map(({ name }) => name)).size).toBe(200);
    for (const {
      name,
      latitudeDeg,
      longitudeDeg,
      lowKm,
      highKm,
      age,
    } of craters) {
      expect(Math.abs(latitudeDeg) <= 90, name).toBe(true);
      expect(Math.abs(longitudeDeg) <= 180, name).toBe(true);
      expect(lowKm > 0 && lowKm <= highKm && highKm <= 300, name).toBe(true);
      const { kind, low, high } = age;
      expect(low !== null, name).toBe(kind !== 'under');
      expect(high !== null, name).toBe(kind === 'under' || kind === 'between');
      if (kind === 'between') expect(low! < high!, name).toBe(true);
      expect((high ?? low)! <= 4.6e9, name).toBe(true);
    }
  });

  it('chaque lieu est confirmé, tranché ou dit sans témoin', () => {
    expect(FILE.confirmed + FILE.settled + FILE.alone).toBe(200);
    // La table a échangé les longitudes de ces deux-là : la Pologne et l'Estonie.
    expect(named('Morasko').longitudeDeg).toBeCloseTo(16.9, 1);
    expect(named('Ilumetsa').longitudeDeg).toBeCloseTo(27.4, 1);
    expect(named('Chelyabinsk').latitudeDeg).toBeCloseTo(54.96, 1);
  });

  it('un grand cratère a toujours son bord ; un lieu arrondi n’en a pas', () => {
    for (const c of craters) if (c.coarse) expect(c.highKm).toBeLessThan(5);
    expect(named('Meteor Crater').coarse).toBe(false);
    expect(named('Carancas').coarse).toBe(true);
  });
});

describe('le bord dessiné', () => {
  it('est partout à un rayon du centre, aux pôles comme au passage de 180°', () => {
    for (const [lat, lon, km] of [
      [35, -111, 1.2],
      [-26.8, 27.4, 250],
      [89.9, 10, 60],
      [67.5, 179.95, 18],
    ] as const)
      for (const point of craterRim(lat, lon, km, EARTH_KM))
        expect(distanceKm([lat, lon], point)).toBeCloseTo(km / 2, 2);
  });

  it('deux points opposés sont à un diamètre', () => {
    const rim = craterRim(51.4, -68.7, 100, EARTH_KM);
    expect(distanceKm(rim[0]!, rim[24]!)).toBeCloseTo(100, 1);
  });

  it('le repère grandit avec le cratère et reste entre 0 et 1', () => {
    const weights = [0.007, 1.2, 24, 100, 250].map(craterWeight);
    expect([...weights].sort((a, b) => a - b)).toEqual(weights);
    expect(weights.every((w) => w >= 0 && w <= 1)).toBe(true);
  });
});

describe('la couche', () => {
  const layer = (ok: boolean) =>
    craterLayer((async () => ({
      ok,
      status: ok ? 200 : 503,
      json: async () => FILE,
    })) as unknown as typeof fetch);
  const NOW = new Date('2027-01-01T00:00:00Z');

  it('montre les mêmes cratères à toute date, rapportés et non mesurés', async () => {
    const { signal } = new AbortController();
    const one = layer(true);
    for (const date of ['1850-01-01', '2026-06-01'].map((d) => new Date(d))) {
      const { events } = await one.fetch(date, NOW, signal);
      expect(events).toHaveLength(200);
      expect(events.every((e) => e.product.kind === 'report')).toBe(true);
    }
    expect(one.maxMarkers).toBeGreaterThanOrEqual(200);
    expect(new Date(CRATERS_PUBLISHED.from).toISOString().slice(0, 7)).toBe(
      FILE.published
    );
  });

  it('un relevé qui n’arrive pas ne dessine rien', async () => {
    const { events } = await layer(false).fetch(
      NOW,
      NOW,
      new AbortController().signal
    );
    expect(events).toHaveLength(0);
  });
});

describe('ce que les textes affirment', () => {
  const captions = TOUR.steps.flatMap((s) =>
    s.kind === 'caption' && s.text ? [s.text] : []
  );

  it('la visite plonge sur des cratères de la liste, dont le bord se dessine', () => {
    const dives = TOUR.steps.flatMap((s) =>
      s.kind === 'showCraters' && s.dive ? [s.dive] : []
    );
    expect(dives.length).toBeGreaterThanOrEqual(6);
    for (const name of dives) expect(named(name)?.coarse, name).toBe(false);
  });

  it('la visite : ses tailles et ses âges sont ceux de la liste', () => {
    const fr = (start: string): string =>
      captions.find((c) => c.fr.startsWith(start))!.fr;
    const km = (name: string): number => named(name).highKm;
    const million = (years: number | null): string =>
      String(Math.round(years! / 1e6));
    expect(captions[0]!.fr).toContain(`${craters.length} cratères`);
    expect(km('Meteor Crater')).toBeCloseTo(1.2, 1);
    expect(named('Meteor Crater').age.high! / 1000).toBeCloseTo(66, 0);
    expect(fr('Tenoumer')).toContain('1,9 km');
    expect(km('Tenoumer')).toBe(1.9);
    expect(named('Tenoumer').age.low! / 1e6).toBeCloseTo(1.6, 1);
    expect(km('Pingualuit')).toBeCloseTo(3.4, 1);
    expect(named('Pingualuit').age.low).toBe(1.4e6);
    for (const [start, name] of [
      ['Manicouagan', 'Manicouagan'],
      ['Gosses', 'Gosses Bluff'],
      ['Le Ries', 'Nördlinger Ries'],
      ['Chicxulub', 'Chicxulub'],
    ] as const)
      expect(fr(start)).toContain(`${km(name)} km`);
    for (const [start, name] of [
      ['Manicouagan', 'Manicouagan'],
      ['Deux lacs', 'West Clearwater Lake'],
      ['Deux lacs', 'East Clearwater Lake'],
      ['Le Ries', 'Nördlinger Ries'],
      ['Chicxulub', 'Chicxulub'],
    ] as const)
      expect(fr(start)).toContain(`${million(named(name).age.low)} million`);
  });

  it('chaque âge et chaque roche ont leur phrase dans les quatre langues', () => {
    for (const dictionary of Object.values(messages))
      for (const key of [...AGE_KINDS, ...ROCKS, 'coarse', 'doubtful'])
        expect(
          (dictionary as Record<string, string>)[`earthEvents.craters.${key}`]
        ).toBeTruthy();
  });
});

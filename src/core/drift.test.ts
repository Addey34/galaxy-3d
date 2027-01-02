import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/bottle-in-the-sea.json';
import {
  arrivalsAt,
  BOTTLES,
  bottleAt,
  castBottles,
  DRIFT_PLACES,
  firstFar,
  isKnownSea,
  isLand,
  monthsOf,
  stepAfter,
  stepsOf,
  type Bottle,
  type Drift,
  type DriftFile,
  type DriftPlaceId,
} from './drift';

const DATA = 'public/assets/drift';
const FILE = JSON.parse(
  readFileSync(`${DATA}/index.json`, 'utf8')
) as DriftFile;
const EUROPE = ['IE', 'GB', 'FR', 'ES', 'PT', 'NO', 'IS', 'FO', 'DK', 'NL'];
let drift: Drift;
const casts = {} as Record<DriftPlaceId, Bottle[]>;
const grey = async (name: string): Promise<Uint8Array> =>
  new Uint8Array(
    await sharp(`${DATA}/${name}`).extractChannel(0).raw().toBuffer()
  );
beforeAll(async () => {
  drift = {
    file: FILE,
    hops: await grey('hops.webp'),
    lands: await grey('lands.webp'),
  };
  for (const { id, lat, lon } of FILE.places)
    casts[id] = castBottles(drift, lat, lon)!;
});
const caption = (words: string): string =>
  TOUR.steps
    .flatMap((step) => ('text' in step && step.text ? [step.text.en] : []))
    .find((text) => text.includes(words))!;
const months = (bottle: Bottle | null): number =>
  Math.round(monthsOf(FILE, bottle!.lats.length - 1));
const share = (id: DriftPlaceId, step: number): number =>
  arrivalsAt(casts[id], step).ashore / BOTTLES;

describe('une bouteille à la mer', () => {
  it('livre ce que son fichier annonce', () => {
    const { hops, lands } = FILE;
    expect(drift.hops.length).toBe(hops.columns * hops.rows * hops.count);
    expect(drift.lands.length).toBe(lands.columns * lands.rows);
    expect(FILE.places.map(({ id }) => id)).toEqual([...DRIFT_PLACES]);
    expect(hops.count).toBe(2 * hops.kept + 1);
    expect(FILE.buoys).toBeGreaterThan(25_000);
  });

  it('sait où est la mer, et refuse la terre et les eaux inconnues', () => {
    expect(isLand(drift, 48.8, 2.3)).toBe(true);
    expect(isLand(drift, 35.95, -5.6)).toBe(false);
    expect(castBottles(drift, 48.8, 2.3)).toBeNull();
    // Sous la glace du pôle Sud, puis au milieu de l'Atlantique.
    expect(isKnownSea(drift, -88, 0)).toBe(false);
    expect(isKnownSea(drift, 30, -40)).toBe(true);
  });

  it('rend toujours les mêmes voyages, sur l’eau, sans saut de plus d’un bond', () => {
    for (const { id, lat, lon } of FILE.places) {
      expect(castBottles(drift, lat, lon)).toEqual(casts[id]);
      for (const { lats, lons, landed } of casts[id]) {
        expect(lats.length).toBeLessThanOrEqual(stepsOf(FILE) + 1);
        lats.forEach((y, i) => {
          const ashore = landed !== undefined && i === lats.length - 1;
          expect(isLand(drift, y, lons[i]!)).toBe(ashore);
        });
      }
    }
  });

  it('avance entre deux places, et passe la ligne de date par le plus court', () => {
    const bottle: Bottle = { lats: [0, 2], lons: [179, -179], landed: null };
    expect(bottleAt(bottle, 0.5)).toEqual({ lat: 1, lon: -180, ashore: false });
    expect(bottleAt(bottle, 9)).toEqual({ lat: 2, lon: -179, ashore: true });
    expect(arrivalsAt([bottle], 0).ashore).toBe(0);
    expect(arrivalsAt([bottle], 1).countries).toEqual([
      { country: null, count: 1 },
    ]);
  });

  it('traverse l’Atlantique depuis la Floride dans le temps que dit la visite', () => {
    const first = months(firstFar(casts.florida, EUROPE));
    expect(caption('first one reaches Europe')).toContain(
      `after ${first} months`
    );
    // Deux ans pour la vraie : la nôtre, la plus rapide sur deux cents, va plus vite, mais pas dix fois.
    expect(first).toBeGreaterThan(8);
    expect(first).toBeLessThan(25);
    const back = arrivalsAt(casts.florida, stepAfter(FILE, 14)).countries.find(
      ({ country }) => country === 'US'
    )!;
    // « une sur quatre »
    expect(back.count / BOTTLES).toBeCloseTo(0.25, 1);
  });

  it('refait le voyage des jouets de bain de 1992', () => {
    const first = months(firstFar(casts.ducks, ['US', 'CA']));
    // Du 10 janvier au 16 novembre 1992 : dix mois.
    expect(Math.abs(first - 10)).toBeLessThanOrEqual(2);
    expect(caption('bath toys')).toContain(`takes ${first}`);
  });

  it('mène vers l’Afrique les bouteilles de 1886, et retient celles du Pacifique', () => {
    const { ashore, countries } = arrivalsAt(casts.paula, stepsOf(FILE));
    const africa = countries
      .filter(({ country }) =>
        ['MG', 'TZ', 'MZ', 'KE', 'ZA', 'KM', 'SO', 'YT'].includes(country ?? '')
      )
      .reduce((sum, { count }) => sum + count, 0);
    expect(africa / BOTTLES).toBeGreaterThan(0.5);
    expect(africa).toBeLessThanOrEqual(ashore);
    expect(countries.some(({ country }) => country === 'AU')).toBe(true);
    // « plus de huit sur dix » flottent encore après dix ans.
    expect(share('patch', stepsOf(FILE))).toBeLessThan(0.2);
  });
});

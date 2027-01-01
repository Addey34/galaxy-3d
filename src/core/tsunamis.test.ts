import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrivalOf,
  FRONT_COLS,
  FRONT_ROWS,
  frontLegs,
  GREAT_QUAKE_IDS,
  heightRank,
  hoursToTell,
  isTsunamiView,
  LAND,
  lastHour,
  reached,
  TSUNAMI_IDS,
  type CoastRow,
  type TsunamiIndex,
} from './tsunamis';
// @ts-expect-error le calcul du générateur est un module Node sans types
import * as ocean from '../../scripts/lib/ocean-travel.mjs';

/** LES TSUNAMIS (lot 67) : les fichiers livrés, confrontés à ce qu'en dit la fiche, et le calcul de la route. */
const FOLDER = 'public/assets/tsunamis/';
const index = JSON.parse(
  readFileSync(`${FOLDER}index.json`, 'utf8')
) as TsunamiIndex;
const coastsOf = (id: string): CoastRow[] =>
  JSON.parse(readFileSync(`${FOLDER}${id}.json`, 'utf8')).places;
const frontOf = (id: string): Uint16Array => {
  const raw = readFileSync(`${FOLDER}${id}.bin`);
  return new Uint16Array(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
  );
};
const toldOf = (id: string) => index.told.find((one) => one.id === id)!;

describe('le relevé livré', () => {
  it('raconte les tsunamis et les séismes de la liste, dans cet ordre', () => {
    expect(index.told.map(({ id }) => id)).toEqual([...TSUNAMI_IDS]);
    expect(index.toldQuakes.map(({ id }) => id)).toEqual([...GREAT_QUAKE_IDS]);
    for (const { id, at } of index.told)
      expect(id).toContain(String(new Date(at).getUTCFullYear()));
  });

  it('tient les phrases de la fiche et de la visite', () => {
    const { tsunamis } = index;
    const share = (test: (row: (typeof tsunamis)[number]) => boolean) =>
      tsunamis.filter(test).length / tsunamis.length;
    // « plus de huit sur dix viennent d'un séisme »
    expect(share(([, , , , cause]) => cause === 0)).toBeGreaterThan(0.8);
    // « environ deux sur trois entourent le Pacifique »
    const pacific = share(
      ([, lat, lon]) =>
        lon >= 120 ||
        lon <= -100 ||
        (lon <= -67 && lat < 8) ||
        (lon <= -85 && lat < 16)
    );
    expect(pacific).toBeGreaterThan(0.6);
    expect(pacific).toBeLessThan(0.73);
    // « le plus ancien a plus de 3 600 ans »
    expect(2027 - Math.min(...tsunamis.map(([year]) => year))).toBeGreaterThan(
      3600
    );
    // Le plus meurtrier, le plus haut, le plus fort.
    const most = (key: 'deaths' | 'highest' | 'magnitude') =>
      [...index.told].sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0))[0]!.id;
    expect(most('deaths')).toBe('sumatra-2004');
    expect(toldOf('sumatra-2004').deaths).toBeGreaterThan(227_000);
    expect(most('highest')).toBe('lituya-1958');
    expect(most('magnitude')).toBe('chile-1960');
    for (const [, , , magnitude, deaths] of index.quakes)
      expect((magnitude ?? 0) >= 8 || (deaths ?? 0) >= 10_000).toBe(true);
  });

  it('donne au Chili de 1960 quinze heures pour Hilo et vingt-deux pour le Japon', () => {
    const rows = coastsOf('chile-1960');
    const hilo = rows.find(
      ([name, , , , seen]) => /^Hilo/.test(name) && seen !== null
    )!;
    expect(hilo[4]! / 60).toBeCloseTo(14.8, 1);
    expect(hilo[3]).toBeGreaterThan(10);
    const japan = rows.filter(
      ([, lat, lon, , seen]) =>
        seen !== null && lat > 30 && lat < 46 && lon > 130 && lon < 146
    );
    expect(Math.min(...japan.map((row) => row[4]!)) / 60).toBeCloseTo(22.4, 1);
  });

  it('a touché l’Inde, le Sri Lanka et la Thaïlande avant 3 h 50, et l’Afrique du Sud avant 12 h 30', () => {
    const rows = coastsOf('sumatra-2004');
    const start = Date.parse(toldOf('sumatra-2004').at);
    const since = (iso: string) => (Date.parse(iso) - start) / 60_000;
    for (const name of [/Colombo/, /Chennai/, /Phuket/]) {
      const hit = rows.filter((row) => name.test(`${row[0]} ${row[6] ?? ''}`));
      expect(Math.min(...hit.map((row) => arrivalOf(row)!))).toBeLessThan(
        since('2004-12-26T03:50:00Z')
      );
    }
    const south = rows.filter(
      ([, lat, lon, , seen]) =>
        seen !== null && lat < -28 && lon > 16 && lon < 33
    );
    const first = Math.min(...south.map((row) => row[4]!));
    expect(first).toBeLessThan(since('2004-12-26T12:30:00Z'));
    expect(first).toBeGreaterThan(600);
  });
});

describe('le calcul de la route', () => {
  it('tombe près des marégraphes', () => {
    const judged = index.told.filter(({ fit }) => fit);
    expect(judged.length).toBeGreaterThanOrEqual(5);
    for (const { id, fit } of judged)
      expect(fit!.medianMinutes, id).toBeLessThan(25);
  });

  it('va à la racine de g fois h, et fait le tour d’une terre', () => {
    // Un océan plat de 4 000 m, coupé par un mur du pôle sud à 60° nord, sur le méridien 30.
    const [rows, cols] = [181, 360];
    const metres = new Int16Array(rows * cols).fill(-4000);
    const at = (lat: number, lon: number) => (lat + 90) * cols + lon + 180;
    for (let lat = -90; lat <= 60; lat++) metres[at(lat, 30)] = 500;
    const grid = ocean.oceanGrid(metres, rows, cols);
    const times = ocean.travelMinutes(grid, [at(0, 0)]) as Float64Array;
    const speed = (Math.sqrt(9.81 * 4000) * 60) / 1000;
    const degreeKm = (Math.PI * 6371) / 180;
    expect(times[at(0, -60)]!).toBeCloseTo((60 * degreeKm) / speed, 0);
    expect(times[at(30, 0)]!).toBeCloseTo((30 * degreeKm) / speed, 0);
    expect(times[at(10, 30)]).toBe(Infinity);
    // Derrière le mur, il faut passer par le nord : bien plus que les 40° en ligne droite.
    expect(times[at(0, 40)]!).toBeGreaterThan((100 * degreeKm) / speed);
  });

  it('fait avancer un front, jamais sur une terre', () => {
    const minutes = frontOf('sumatra-2004');
    expect(minutes).toHaveLength(FRONT_ROWS * FRONT_COLS);
    const at = (lat: number, lon: number) =>
      minutes[(Math.round(lat) + 90) * FRONT_COLS + Math.round(lon) + 180]!;
    // Le Sahara, l'Himalaya ; puis le large, de plus en plus tard.
    expect(at(24, 10)).toBe(LAND);
    expect(at(30, 85)).toBe(LAND);
    expect(at(0, 90)).toBeLessThan(at(0, 75));
    expect(at(0, 75)).toBeLessThan(at(0, 55));
    const legs = frontLegs(minutes, 180);
    expect(legs.length).toBeGreaterThan(40);
    for (const [lat, lon] of legs) {
      const near = [
        at(Math.floor(lat), Math.floor(lon)),
        at(Math.min(90, Math.ceil(lat)), Math.min(179, Math.ceil(lon))),
      ];
      expect(Math.min(...near)).toBeLessThanOrEqual(180);
      expect(near).not.toContain(LAND);
    }
    expect(frontLegs(minutes, -1)).toEqual([]);
  });

  it('coupe un carré à l’endroit exact', () => {
    const minutes = new Uint16Array(FRONT_ROWS * FRONT_COLS).fill(LAND);
    const south = 90 * FRONT_COLS + 180;
    minutes[south] = minutes[south + FRONT_COLS] = 0;
    minutes[south + 1] = minutes[south + FRONT_COLS + 1] = 100;
    const [leg] = frontLegs(minutes, 25);
    expect(leg![1]).toBeCloseTo(0.25);
    expect(leg![3]).toBeCloseTo(0.25);
  });
});

describe('ce que la fiche en dit', () => {
  const rows: CoastRow[] = [
    ['A', 0, 0, 1, 10, 12],
    ['B', 0, 0, 5, 20, 22],
    ['C', 0, 0, 2, null, 30],
    ['D', 0, 0, 3, 200, 190, 'Port D', 1.5],
    ['E', 0, 0, 4, null, null],
  ];
  it('compte les endroits atteints, l’heure relevée avant la calculée', () => {
    expect(reached(rows, 11)).toEqual({ done: 1, all: 4 });
    expect(reached(rows, 30)).toEqual({ done: 3, all: 4 });
  });
  it('cite le plus haut de chaque tranche d’heures, au nom et à la hauteur du point de l’heure', () => {
    expect(hoursToTell(rows, 2)).toEqual([
      { name: 'B', minutes: 20, height: 5 },
      { name: 'Port D', minutes: 200, height: 1.5 },
    ]);
    expect(hoursToTell(rows, 12)).toHaveLength(3);
    expect(hoursToTell([], 8)).toEqual([]);
  });
  it('borne le curseur à une heure utile', () => {
    expect(lastHour(rows)).toBe(4);
    for (const { id } of index.told) {
      const hours = lastHour(coastsOf(id));
      expect(hours, id).toBeGreaterThanOrEqual(2);
      expect(hours, id).toBeLessThanOrEqual(30);
    }
  });
  it('range les hauteurs', () => {
    expect([0.1, 0.5, 2, 5, 10, 50].map(heightRank)).toEqual([
      0, 1, 2, 3, 4, 4,
    ]);
    expect(isTsunamiView('sumatra-2004')).toBe(true);
    expect(isTsunamiView('')).toBe(false);
  });
});

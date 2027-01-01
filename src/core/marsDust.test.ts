import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/mars-dust-storms.json';
import { DUST_DAYS } from '@/ui/marsDustBlock';
import {
  blendDust,
  coversSol,
  decodeMeans,
  directLightLost,
  dustNeighbours,
  dustSolAt,
  dustSolMs,
  fileSolOf,
  isObserved,
  marsYearAt,
  tauOf,
  type DustFile,
} from './marsDust';

const DIR = 'public/assets/mars-dust';
const file = JSON.parse(readFileSync(`${DIR}/dust.json`, 'utf8')) as DustFile;
const means = decodeMeans(file);
const solOf = (iso: string): number => dustSolAt(file, Date.parse(iso));
const meanOn = (iso: string): number =>
  means[Math.round(solOf(iso)) - file.firstSol]!;

/** L'épaisseur optique d'une maille, un jour donné. Longitudes EST, −180 à 180. */
function tauAt(iso: string, lat: number, lon: number): number {
  const sol = Math.round(solOf(iso));
  const first = fileSolOf(file, sol);
  const bytes = readFileSync(`${DIR}/dust-${first}.bin`);
  const row = Math.min(Math.floor((90 - lat) / 5), file.rows - 1);
  const column = Math.round((lon + 180) / 5) % file.columns;
  const at = ((sol - first) * file.rows + row) * file.columns + column;
  return tauOf(bytes[at]!, file.maxTau);
}
const average = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;
const box = (
  iso: string,
  lats: readonly number[],
  lons: readonly number[]
): number =>
  average(lats.flatMap((lat) => lons.map((lon) => tauAt(iso, lat, lon))));

describe('la poussière de Mars, fichiers livrés', () => {
  it('a tous ses jours, dans des fichiers entiers', () => {
    expect(means).toHaveLength(file.sols);
    const perDay = file.columns * file.rows;
    let days = 0;
    for (const { sol } of file.files) {
      const size = readFileSync(`${DIR}/dust-${sol}.bin`).length;
      expect(size % perDay).toBe(0);
      expect(fileSolOf(file, sol)).toBe(sol);
      days += size / perDay;
    }
    expect(days).toBe(file.sols);
  });

  // La date est retrouvée par le générateur : deux dates publiées la jugent de l'extérieur.
  it('place le début des années martiennes à leur date publiée', () => {
    const start = (year: number): number =>
      dustSolMs(file, file.years.find(([y]) => y === year)![1]);
    // Équinoxes de printemps de Mars : 5 mai 2017 et 7 février 2021 (planetary.org/articles/mars-calendar, lu le 2027-01-01).
    for (const [year, iso] of [
      [34, '2017-05-05T12:00:00Z'],
      [36, '2021-02-07T12:00:00Z'],
    ] as const)
      expect(Math.abs(start(year) - Date.parse(iso)) / 86_400_000).toBeLessThan(
        1.5
      );
  });

  it('met la tempête du 6 juin 2018 où la caméra MARCI la montre', () => {
    const day = '2018-06-06T12:00:00Z';
    const storm = box(day, [20, 10, 0], [-45, -35, -25, -15, -5, 5]);
    // Mêmes latitudes, de l'autre côté de la planète ; puis le miroir est-ouest, qu'une longitude retournée remplirait.
    expect(storm).toBeGreaterThan(
      3 * box(day, [20, 10, 0], [135, 145, 155, 165, 175])
    );
    expect(storm).toBeGreaterThan(2 * box(day, [20, 10, 0], [35, 45]));
    // Le miroir nord-sud.
    expect(storm).toBeGreaterThan(
      2 * box(day, [-20, -30], [-45, -35, -25, -15, -5, 5])
    );
  });

  it('couvre la planète le 9 juillet 2018, sauf le pôle nord', () => {
    const day = '2018-07-09T12:00:00Z';
    const all = Array.from({ length: 36 }, (_, i) => -180 + 10 * i);
    expect(box(day, [80, 75], all)).toBeLessThan(1);
    expect(box(day, [10, 0, -10, -20, -30], all)).toBeGreaterThan(3);
  });

  it('suit les deux rovers : Opportunity d’abord, Curiosity dix jours plus tard', () => {
    const opportunity = [-2, -5.4] as const;
    const curiosity = [-4.6, 137.4] as const;
    const days = [5, 6, 7, 8, 9, 10].map(
      (d) => `2018-06-${String(d).padStart(2, '0')}T12:00:00Z`
    );
    const over = (place: readonly [number, number]): number =>
      Math.max(...days.map((day) => tauAt(day, ...place)));
    expect(over(opportunity)).toBeGreaterThan(4);
    expect(tauAt('2018-06-07T12:00:00Z', ...curiosity)).toBeLessThan(1);
    expect(tauAt('2018-06-20T12:00:00Z', ...curiosity)).toBeGreaterThan(5);
    // La page des sources : le rover a mesuré 10,8, plus de deux fois ce que dit la carte.
    expect(10.8 / over(opportunity)).toBeGreaterThan(2);
  });

  it('ne connaît que deux tempêtes planétaires, en 2007 et en 2018', () => {
    const years = new Set<number>();
    means.forEach((mean, i) => {
      if (mean >= 2)
        years.add(
          new Date(dustSolMs(file, file.firstSol + i)).getUTCFullYear()
        );
    });
    expect([...years]).toEqual([2007, 2018]);
  });
});

describe('les phrases qui citent la poussière', () => {
  const shown = (id: string): number =>
    meanOn(DUST_DAYS.find((d) => d.id === id)!.date);

  it('les jours de la fiche disent vrai', () => {
    expect(shown('before')).toBeLessThan(0.45);
    expect(shown('opportunity')).toBeGreaterThan(1);
    expect(shown('peak')).toBe(Math.max(...means));
    expect(shown('after')).toBeLessThan(shown('peak') / 5);
    expect(shown('storm2007')).toBeGreaterThan(2);
  });

  it('la visite cite la lumière perdue du pire jour', () => {
    const percent = Math.round(100 * directLightLost(shown('peak')));
    for (const text of ['97%', '97 %'])
      expect(JSON.stringify(TOUR)).toContain(text);
    expect(percent).toBe(97);
  });
});

describe('lecture à une date', () => {
  it('aller et retour entre un instant et son jour martien', () => {
    expect(dustSolAt(file, dustSolMs(file, 6000))).toBeCloseTo(6000, 6);
  });

  it('encadre un instant, et se tient aux deux bouts', () => {
    expect(dustNeighbours(file, 6000.25)).toEqual({
      a: 6000,
      b: 6001,
      share: 0.25,
    });
    const last = file.firstSol + file.sols - 1;
    expect(dustNeighbours(file, last + 0.4)).toEqual({
      a: last,
      b: last,
      share: 0,
    });
    expect(coversSol(file, last + 0.4)).toBe(true);
    expect(coversSol(file, last + 0.6)).toBe(false);
    expect(coversSol(file, file.firstSol - 0.6)).toBe(false);
  });

  it('dit l’année martienne, la première entamée comprise', () => {
    expect(marsYearAt(file, file.firstSol)).toEqual({
      year: 28,
      from: file.firstSol,
      to: file.years[0]![1],
    });
    expect(marsYearAt(file, solOf('2018-06-10T12:00:00Z')).year).toBe(34);
    const { year, to } = marsYearAt(file, file.firstSol + file.sols - 1);
    expect([year, to]).toEqual([36, file.firstSol + file.sols]);
  });

  it('sait quels jours l’instrument a regardés', () => {
    const [from, to] = file.unobserved[0]!;
    expect(isObserved(file, from - 1)).toBe(true);
    expect(isObserved(file, from)).toBe(false);
    expect(isObserved(file, to)).toBe(false);
    expect(isObserved(file, to + 1)).toBe(true);
  });

  it('mêle deux cartes', () => {
    const out = new Uint8Array(2);
    blendDust(Uint8Array.of(0, 100), Uint8Array.of(100, 200), 0.25, out);
    expect([...out]).toEqual([25, 125]);
  });
});

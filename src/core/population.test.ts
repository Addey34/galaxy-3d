import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/the-earth-fills-up.json';
import {
  dotsAt,
  peopleAround,
  roundPeople,
  stageOfYear,
  towards,
  type PopulationFile,
} from './population';

const DATA = 'public/assets/population';
const FILE = JSON.parse(
  readFileSync(`${DATA}/index.json`, 'utf8')
) as PopulationFile;
const at = (year: number): number => stageOfYear(FILE, year);
let cells: Uint8Array;
beforeAll(async () => {
  cells = new Uint8Array(
    await sharp(`${DATA}/people.webp`).extractChannel(0).raw().toBuffer()
  );
});

describe('un point par million de personnes', () => {
  it('chaque étape a son compte : cinq il y a 12 000 ans, près de 8 000 aujourd’hui', () => {
    expect(FILE.totals).toHaveLength(FILE.years.length);
    FILE.years.forEach((_, k) =>
      expect(dotsAt(FILE, k)).toBe(Math.round(FILE.totals[k]! / 1e6))
    );
    expect(dotsAt(FILE, 0)).toBe(5);
    expect(dotsAt(FILE, at(2023))).toBeGreaterThan(7500);
  });

  it('les Amériques perdent plus de huit personnes sur dix entre 1500 et 1600', () => {
    const [before, after] = [1500, 1600].map(
      (year) => FILE.americas[at(year)]!
    );
    expect(after! / before!).toBeLessThan(0.2);
    expect(Math.round(before! / 1e7)).toBe(6);
    expect(Math.round(after! / 1e7)).toBe(1);
  });

  it('un milliard d’humains vers 1800, et la moitié de ceux d’aujourd’hui nés d’une Terre deux fois moins peuplée en 1970', () => {
    expect(FILE.totals[at(1800)]! / 1e9).toBeCloseTo(1, 1);
    expect(FILE.totals[at(2023)]! / FILE.totals[at(1970)]!).toBeGreaterThan(2);
  });
});

describe('autour d’un endroit', () => {
  const near = (id: string, year: number): number => {
    const { lat, lon } = FILE.places.find((place) => place.id === id)!;
    return peopleAround(FILE, cells, FILE.grid.years.indexOf(year), lat, lon);
  };
  it('Paris, Le Caire, Dacca : des millions aujourd’hui, peu il y a 12 000 ans', () => {
    expect(near('paris', 2023) / 1e6).toBeGreaterThan(10);
    expect(near('paris', 2023) / 1e6).toBeLessThan(18);
    expect(near('cairo', 2023) / 1e6).toBeGreaterThan(30);
    expect(near('dhaka', 2023) / 1e6).toBeGreaterThan(45);
    expect(near('paris', -10_000)).toBeLessThan(3000);
  });
  it('le milieu de l’océan est vide, et le tour de la Terre se referme', () => {
    expect(peopleAround(FILE, cells, 10, -40, -140)).toBe(0);
    const fiji = (lon: number) => peopleAround(FILE, cells, 10, -16.7, lon);
    expect(fiji(179.9)).toBeGreaterThan(0);
    expect(fiji(-180.1)).toBeCloseTo(fiji(179.9), 5);
  });
  it('deux chiffres, pas plus', () => {
    expect(roundPeople(12_345_678)).toBe(12_000_000);
    expect(roundPeople(3)).toBe(0);
  });
});

it('un cercle revient à la bonne distance de son centre', () => {
  const north = towards({ lat: 10, lon: 20 }, 111.195, 0);
  expect(north.lat).toBeCloseTo(11, 5);
  expect(towards({ lat: 0, lon: 179.5 }, 111.195, 90).lon).toBeCloseTo(
    -179.5,
    5
  );
});

it('la visite ne demande que des étapes qui existent', () => {
  const steps = TOUR.steps as { kind: string; year?: number; until?: number }[];
  for (const { kind, year, until } of steps)
    if (kind === 'showPeople')
      for (const one of [year, until])
        if (one !== undefined) expect(FILE.years).toContain(one);
});

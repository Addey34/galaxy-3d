import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/warming-earth.json';
import {
  lastYear,
  meanOver,
  TOLD_YEAR,
  warmedBy,
  WARMING_PLACES,
  warmthAt,
  warmthHistory,
  warmthInk,
  WARMTH_INKS,
  type Warming,
  type WarmingPlaceId,
} from './warming';

const DATA = 'public/assets/warming';
let warming: Warming;
beforeAll(async () => {
  warming = {
    file: JSON.parse(readFileSync(`${DATA}/index.json`, 'utf8')),
    years: new Uint8Array(
      await sharp(`${DATA}/years.webp`).extractChannel(0).raw().toBuffer()
    ),
  };
});
const historyOf = (id: WarmingPlaceId) =>
  warmthHistory(
    warming,
    warming.file.places.find((p) => p.id === id)!
  );
const globe = (year: number): number =>
  warming.file.globe[year - warming.file.first]!;

describe('la Terre qui se réchauffe', () => {
  it('a la taille annoncée, et la moyenne qui dénonce un navigateur brouilleur', () => {
    const { rows, columns, globe: means, mean, places } = warming.file;
    expect(warming.years).toHaveLength(rows * columns * means.length);
    const sum = warming.years.reduce((total, byte) => total + byte, 0);
    expect(sum / warming.years.length).toBeCloseTo(mean, 2);
    expect(places.map(({ id }) => id)).toEqual([...WARMING_PLACES]);
  });

  it('redonne la moyenne de la NASA, chaque année', () => {
    const { rows, first } = warming.file;
    for (const year of [1900, 1944, 1980, 2016, 2024]) {
      let [sum, total] = [0, 0];
      for (let r = 0; r < rows; r++)
        for (let lon = -179; lon < 180; lon += 2) {
          const lat = r * 2 - 89;
          const value = warmthAt(warming, lat, lon, year);
          if (value === null) continue;
          const weight = Math.cos((lat * Math.PI) / 180);
          sum += value * weight;
          total += weight;
        }
      expect(
        Math.abs(sum / total - globe(year)),
        String(year)
      ).toBeLessThanOrEqual(0.04);
    }
    expect(first).toBe(1880);
  });

  it('vaut zéro en moyenne de 1951 à 1980 : c’est la référence', () => {
    for (const id of WARMING_PLACES)
      expect(
        Math.abs(meanOver(warming.file, historyOf(id), 1951, 1980)!)
      ).toBeLessThan(0.06);
  });

  it('dit « pas de mesure » plutôt que zéro', () => {
    expect(warmthAt(warming, -85, 100, 1880)).toBeNull();
    expect(
      warmedBy(warming, warmthHistory(warming, { lat: -85, lon: 100 }))
    ).toBeNull();
  });

  it('colore comme la légende, du bleu au rouge', () => {
    expect(warmthInk(0)).toBe('rgb(236 235 231)');
    expect(warmthInk(-9)).toBe('rgb(20 51 125)');
    expect(warmthInk(9)).toBe('rgb(77 3 32)');
    const values = WARMTH_INKS.map(([value]) => value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it('tient ce que disent la fiche et la visite', () => {
    const { lastFull, first, arcticDecade } = warming.file;
    const full = warming.file.globe.slice(0, lastFull - first + 1);
    const warmest = full
      .map((value, i) => [first + i, value] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 11)
      .map(([year]) => year)
      .sort();
    expect(warmest).toEqual(Array.from({ length: 11 }, (_, i) => 2015 + i));
    expect(globe(2024).toFixed(1)).toBe('1.3');
    // Depuis 1980, aucune année plus froide que la moyenne.
    for (let year = 1980; year <= lastYear(warming.file); year++)
      expect(globe(year)).toBeGreaterThan(0);

    const decade = meanOver(warming.file, warming.file.globe, 2016, 2025)!;
    expect(arcticDecade / decade).toBeGreaterThan(2);
    expect(warmedBy(warming, historyOf('arctic'))).toBeGreaterThan(
      2 * warmedBy(warming, warming.file.globe)!
    );
    expect(warmedBy(warming, historyOf('cold-spot'))).toBeLessThan(-0.3);
    expect(historyOf('cold-spot')[2015 - first]).toBeLessThan(-1);
    const pacific = historyOf('el-nino');
    expect(pacific[2015 - first]).toBe(Math.max(...pacific.map((v) => v ?? 0)));
    expect(
      TOUR.steps.flatMap((step) => ('year' in step ? [step.year] : []))
    ).toEqual([1909, 1909, 2024, ...Object.values(TOLD_YEAR)]);
  });
});

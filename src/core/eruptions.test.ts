import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/great-eruptions.json';
import {
  ERUPTION_IDS,
  eruptionNoon,
  isEruptionView,
  noonAt,
  plumePuffs,
  type EruptionIndex,
} from './eruptions';

const FILE = JSON.parse(
  readFileSync('public/assets/eruptions/index.json', 'utf8')
) as EruptionIndex;

describe('le relevé livré', () => {
  it('raconte les éruptions attendues, de la plus ancienne à la plus récente', () => {
    expect(FILE.told.map(({ id }) => id)).toEqual([...ERUPTION_IDS]);
    const years = FILE.told.map(({ year }) => year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });

  it('ne donne une hauteur qu’avec son sens, et toujours plus haut que le volcan', () => {
    for (const { plumeKm, sense, elevationM, page } of FILE.told) {
      expect(page).toMatch(/^https:/);
      expect(plumeKm === null).toBe(sense === undefined);
      if (plumeKm !== null) expect(plumeKm).toBeGreaterThan(elevationM / 1000);
    }
  });

  it('compte les volcans près d’un bord, et les range du plus faible au plus fort', () => {
    expect(FILE.nearEdge).toBeLessThan(FILE.volcanoes.length);
    expect(FILE.nearEdge / FILE.volcanoes.length).toBeGreaterThan(0.7);
    const strengths = FILE.volcanoes.map(([, , vei]) => vei ?? 0);
    expect(strengths).toEqual([...strengths].sort((a, b) => a - b));
    expect(FILE.volcanoes.reduce((sum, row) => sum + row[4], 0)).toBe(
      FILE.eruptions
    );
  });
});

describe('midi au volcan', () => {
  it('suit la longitude', () => {
    const day = new Date('1991-06-15T20:00:00Z');
    expect(noonAt(day, 0).toISOString()).toBe('1991-06-15T12:00:00.000Z');
    expect(noonAt(day, 90).toISOString()).toBe('1991-06-15T06:00:00.000Z');
    expect(noonAt(day, -90).toISOString()).toBe('1991-06-15T18:00:00.000Z');
  });

  it('garde le jour de la scène quand celui de l’éruption n’est pas connu', () => {
    const scene = new Date('2027-01-01T09:00:00Z');
    const vesuvius = FILE.told.find(({ id }) => id === 'vesuvius-79')!;
    expect(eruptionNoon(vesuvius, scene).toISOString().slice(0, 10)).toBe(
      '2027-01-01'
    );
    const tambora = FILE.told.find(({ id }) => id === 'tambora-1815')!;
    expect(eruptionNoon(tambora, scene).toISOString().slice(0, 13)).toBe(
      '1815-04-10T04'
    );
  });
});

describe('la silhouette du panache', () => {
  it('atteint la hauteur mesurée sans la dépasser', () => {
    const tops = plumePuffs(1).map(([up, , radius]) => up + radius);
    expect(Math.max(...tops)).toBeLessThanOrEqual(1);
    expect(Math.max(...tops)).toBeGreaterThan(0.97);
  });

  it('monte peu à peu, et s’ouvre en haut seulement', () => {
    for (const grown of [0.2, 0.5, 0.8])
      for (const [up, , radius] of plumePuffs(grown))
        expect(up + radius).toBeLessThanOrEqual(grown);
    const wide = (grown: number): number =>
      Math.max(...plumePuffs(grown).map(([, aside]) => Math.abs(aside)));
    expect(wide(1)).toBeGreaterThan(0.25);
    expect(wide(0.6)).toBeLessThan(0.1);
    expect(plumePuffs(0)).toEqual([]);
  });

  it('est toujours la même', () => {
    expect(plumePuffs(0.9)).toEqual(plumePuffs(0.9));
  });
});

describe('la visite', () => {
  it('montre chaque éruption le jour et à l’heure où il y fait jour', () => {
    let date = '';
    for (const step of TOUR.steps) {
      if (step.kind === 'jumpToDate') date = step.date!.$date;
      if (step.kind !== 'showEruptions') continue;
      expect(isEruptionView(step.view!)).toBe(true);
      const told = FILE.told.find(({ id }) => id === step.view);
      if (!told) continue;
      const noon = eruptionNoon(told, new Date(date));
      expect(
        Math.abs(noon.getTime() - Date.parse(date)) / 3_600_000,
        step.view
      ).toBeLessThan(1);
    }
  });

  it('dit les mêmes hauteurs que la fiche', () => {
    let view = '';
    for (const step of TOUR.steps) {
      if (step.kind === 'showEruptions') view = step.view!;
      const text = step.text?.fr;
      const plume = FILE.told.find(({ id }) => id === view)?.plumeKm;
      if (text?.includes('cendre est montée') || text?.includes('a lancé'))
        expect(text, view).toContain(`${plume} km`);
    }
  });
});

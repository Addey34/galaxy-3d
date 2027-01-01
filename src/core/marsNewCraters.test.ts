import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import { orientationAt } from '@/config/groundSky';
import type { CelestialBodyConfig } from '@/types';
import { EphemerisService } from './EphemerisService';
import { sunOverhead } from './groundSky';
import { sunAltitudeDeg } from './localDaylight';
import {
  findNewCrater,
  isCloseUp,
  newCraterDotPx,
  newCraterGroups,
  type NewMarsCraterFile,
} from './marsNewCraters';

/** LES CRATÈRES NEUFS DE MARS (lot 64) : le fichier livré, confronté aux séismes, aux images livrées et au calcul du Soleil. */
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const file = read(
  'public/assets/mars-new-craters/craters.json'
) as NewMarsCraterFile;
const targets = read('scripts/imagery-tile-targets.json').targets as Record<
  string,
  {
    publication?: string;
    source: { window: Record<'west' | 'east' | 'south' | 'north', number> };
    provenance: { imageStart: string; incidenceDeg: number };
  }
>;
const close = file.craters.filter(isCloseUp);
const service = new EphemerisService();
let mars!: CelestialBodyConfig;
forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
  if (name === 'mars') mars = config;
});

/** La hauteur du Soleil au-dessus d'un lieu de Mars, degrés. */
function sunHeight(at: string, lat: number, lon: number): number {
  const date = new Date(at);
  const { x, y, z } = service.getHeliocentricAU(mars.astroBody!, date);
  const sun = sunOverhead(orientationAt('mars', mars, date)!, {
    x: -x,
    y: -y,
    z: -z,
  });
  return sunAltitudeDeg(
    { latitudeDeg: lat, longitudeDeg: lon },
    { latitudeDeg: sun.latDeg, longitudeDeg: sun.lonDeg }
  );
}

describe('les cratères neufs de Mars', () => {
  it('sont nés entre deux photos, et le disent quand on peut le dire', () => {
    expect(file.craters).toHaveLength(file.counts.catalogue + 1);
    const undated = file.craters.filter(({ from }) => !from);
    expect(undated).toHaveLength(file.counts.undated);
    for (const { id, from, to } of file.craters) {
      if (!from) continue;
      expect(Date.parse(from), id).toBeLessThanOrEqual(Date.parse(to!));
    }
  });

  it('se voient de près là où une image livrée les couvre, à l’heure de sa photo', () => {
    expect(close).toHaveLength(5);
    const regions = Object.values(targets).filter(
      ({ publication }) => publication === 'new-craters-064'
    );
    for (const { id, lat, lon, to } of close) {
      const over = regions.filter(
        ({ source: { window: w } }) =>
          lat > w.south && lat < w.north && lon > w.west && lon < w.east
      );
      expect(over.length, id).toBeGreaterThan(0);
      for (const { provenance } of over) {
        expect(provenance.imageStart.slice(0, 10) > to!, id).toBe(true);
        // L'angle du Soleil que publie l'archive, retrouvé par le calcul : la place, la date et le repère sont les bons.
        const height = sunHeight(provenance.imageStart, lat, lon);
        expect(
          Math.abs(90 - provenance.incidenceDeg - height),
          id
        ).toBeLessThan(1);
      }
    }
  });

  it('placent le séisme du 24 décembre 2021 sur son cratère', () => {
    const quake = (
      read('public/assets/quakes/mars.json') as {
        quakes: { id: string; at: string; lat: number; lon: number }[];
      }
    ).quakes.find(({ id }) => id === 'S1094b')!;
    const crater = findNewCrater(file, 'december-2021')!;
    expect(quake.lat).toBeCloseTo(crater.lat, 2);
    expect(quake.lon).toBeCloseTo(crater.lon, 2);
    expect(quake.at.slice(0, 10)).toBe(crater.from);
  });

  it('se rangent sans se répéter, du plus large au moins large', () => {
    const groups = newCraterGroups(file, 12);
    const named = groups.flatMap(({ craters }) => craters);
    expect(new Set(named).size).toBe(named.length);
    expect(groups.map(({ key }) => key)).toEqual([
      'close',
      'largest',
      'dated',
      'ice',
    ]);
    expect(groups[0]!.craters[0]!.id).toBe('december-2021');
    expect(groups[1]!.craters[0]!.metres).toBeGreaterThan(50);
    for (const { from } of groups[2]!.craters) expect(from).toBeDefined();
    const sizes = groups[1]!.craters.map(newCraterDotPx);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    expect(Math.min(...file.craters.map(newCraterDotPx))).toBe(1.5);
    expect(Math.max(...sizes)).toBeLessThan(6);
  });

  it('disent dans la visite ce que dit le relevé, à la lumière du jour', () => {
    const tour = read('src/registry/tours/mars-new-craters.json') as {
      steps: {
        kind: string;
        crater?: string;
        date?: { $date: string };
        text?: Record<string, string>;
      }[];
    };
    let date = '';
    const shown: string[] = [];
    for (const [i, step] of tour.steps.entries()) {
      if (step.date) date = step.date.$date;
      if (step.kind !== 'showNewCraters' || !step.crater) continue;
      const crater = findNewCrater(file, step.crater)!;
      shown.push(step.crater);
      expect(
        sunHeight(date, crater.lat, crater.lon),
        crater.id
      ).toBeGreaterThan(25);
      if (crater.id === 'ESP_036059_1835') continue;
      const said = tour.steps[i + 1]!.text!['en']!;
      expect(said).toContain(`${Math.round(crater.metres)} m`);
      expect(said).toContain(
        crater.id === 'ESP_053745_1915' ? 'big bus' : crater.to!.slice(0, 4)
      );
    }
    expect([...shown].sort()).toEqual(close.map(({ id }) => id).sort());
    expect(
      tour.steps.map(({ text }) => text?.['en'] ?? '').join(' ')
    ).toContain(file.craters.length.toLocaleString('en'));
  });
});

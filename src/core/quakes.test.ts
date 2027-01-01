import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import GAZETTEER from '../../public/assets/gazetteer/mars.json';
import TOUR from '@/registry/tours/moon-and-mars-quakes.json';
import {
  placedQuakes,
  quakeDotPx,
  type MarsQuakeFile,
  type MoonQuakeFile,
  type PlacedQuake,
} from './quakes';

const read = <T>(world: string): T =>
  JSON.parse(readFileSync(`public/assets/quakes/${world}.json`, 'utf8')) as T;
const moon = read<MoonQuakeFile>('moon');
const mars = read<MarsQuakeFile>('mars');
const files = { moon: placedQuakes(moon), mars: placedQuakes(mars) };
const quake = (world: 'moon' | 'mars', id: string): PlacedQuake =>
  files[world].find((q) => q.id === id)!;

interface Spot {
  lat: number;
  lon: number;
}
const marsKm = (a: Spot, b: Spot): number => {
  const rad = Math.PI / 180;
  const cos =
    Math.sin(a.lat * rad) * Math.sin(b.lat * rad) +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.cos((a.lon - b.lon) * rad);
  return 3389.5 * Math.acos(Math.min(1, cos));
};

describe('les séismes de la Lune et de Mars', () => {
  it('donne à chaque secousse un nom unique et un point qui se voit', () => {
    for (const quakes of Object.values(files)) {
      expect(new Set(quakes.map((q) => q.id)).size).toBe(quakes.length);
      for (const q of quakes) expect(quakeDotPx(q), q.id).toBeGreaterThan(1.5);
    }
  });

  it('ne place jamais une secousse sous l’atterrisseur faute de lieu', () => {
    for (const q of mars.quakes)
      expect(marsKm(q, mars.lander), q.id).toBeGreaterThan(10);
  });

  it('compte les séismes de Cerberus Fossae, et la photo mesure l’erreur', () => {
    const faults = GAZETTEER.find((p) => p.name === mars.region.name)!;
    const quakes = mars.quakes.filter((q) => !q.impact);
    const near = quakes.filter((q) => marsKm(q, faults) < mars.region.withinKm);
    expect([near.length, quakes.length]).toEqual([
      mars.region.quakes,
      mars.region.of,
    ]);
    const missed = mars.quakes.filter((q) => q.estimate);
    expect(missed.map((q) => q.id)).toEqual(['S1000a', 'S1094b']);
    for (const q of missed)
      expect(Math.abs(marsKm(q, q.estimate!) - q.missKm!)).toBeLessThan(1);
  });

  it('garde les foyers sous le sol, et resserre leur marge vers les pôles', () => {
    for (const nest of files.moon.filter((q) => q.kind === 'nest')) {
      expect(nest.depthKm, nest.id).toBeGreaterThan(500);
      expect(nest.depthKm, nest.id).toBeLessThan(1500);
    }
    expect(quake('moon', 'A1').errorDeg).toBeCloseTo(4.43, 1);
  });
});

describe('les phrases de la visite', () => {
  const captions = TOUR.steps.flatMap((step) =>
    step.kind === 'caption' && step.text ? [step.text.fr] : []
  );
  const said = (part: string): string =>
    captions.find((text) => text.includes(part)) ?? `jamais dit : ${part}`;

  // Celle du 7 mars 2021 se montre douze heures après, de jour, et la légende le dit.
  it('montre chaque secousse le jour où elle a eu lieu', () => {
    let date = '';
    let shown = 0;
    for (const step of TOUR.steps) {
      if (step.kind === 'jumpToDate') date = step.date!.$date;
      if (step.kind !== 'showQuakes') continue;
      const q = quake(step.world as 'moon' | 'mars', step.quake!);
      expect(q, step.quake).toBeDefined();
      shown++;
      if (q.at) expect(q.at.slice(0, 10)).toBe(date.slice(0, 10));
    }
    expect(shown).toBe(6);
  });

  it('cite les nombres des relevés', () => {
    expect(quake('moon', 'Apollo 12 LM').minutes).toBe(65);
    expect(said('20 novembre 1969')).toContain('1 h 5 min');
    const nest = quake('moon', 'A1');
    expect(said('triangles verts')).toContain(
      `à ${nest.depthKm} km de profondeur, l’a fait ${nest.quakes} fois`
    );
    const strong = quake('moon', '1975-01-03');
    const sizes = moon.shallow.map((q) => q.magnitude);
    expect(strong.magnitude).toBe(Math.max(...sizes));
    expect(sizes.filter((m) => m === strong.magnitude)).toHaveLength(2);
    expect(strong.minutes).toBe(153);
    expect(said('3 janvier 1975')).toContain('2 h 33 min');
    const far = marsKm(quake('mars', 'S0809a'), mars.lander);
    expect(far).toBeGreaterThan(1700);
    expect(far).toBeLessThan(1800);
    expect(quake('mars', 'S0809a').magnitude).toBe(3.3);
    expect(said('7 mars 2021')).toContain('12 heures plus tard');
    expect(said('7 mars 2021')).toContain(
      `les ${mars.region.of} séismes qu’on a su placer, ${mars.region.quakes} viennent`
    );
    expect(said('rond vide')).toContain(
      `à ${quake('mars', 'S1094b').missKm} km de là`
    );
    const biggest = quake('mars', 'S1222a').magnitude!;
    expect(biggest).toBe(Math.max(...mars.quakes.map((q) => q.magnitude ?? 0)));
    expect(said('4 mai 2022')).toContain(
      `Magnitude ${String(biggest).replace('.', ',')}`
    );
  });
});

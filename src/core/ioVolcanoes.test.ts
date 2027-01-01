import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  timesWorldElectricity,
  totalGigawatts,
  volcanoDotPx,
  volcanoNamed,
  weakestWithin,
  type IoVolcanoFile,
} from './ioVolcanoes';
import TOUR from '@/registry/tours/io-volcanic-world.json';

const file = JSON.parse(
  readFileSync('public/assets/io-volcanoes/sources.json', 'utf8')
) as IoVolcanoFile;
const [loki] = file.sources;

describe('volcans de Io', () => {
  it('porte toutes les sources de l’article, et leur total imprimé', () => {
    expect(file.sources).toHaveLength(343);
    expect(Math.round(totalGigawatts(file) / 100) / 10).toBe(57.7);
  });

  it('met Loki Patera en tête, sur sa cuvette : 51° est, pas 308°', () => {
    expect(loki).toMatchObject({ name: 'Loki Patera', gigawatts: 9600 });
    const places = JSON.parse(
      readFileSync('public/assets/gazetteer/io.json', 'utf8')
    ) as { name: string; lat: number; lon: number }[];
    const patera = places.find(({ name }) => name === 'Loki Patera')!;
    expect(Math.abs(loki!.lon - patera.lon)).toBeLessThan(1);
    expect(Math.abs(loki!.lat - patera.lat)).toBeLessThan(1);
  });

  it('compare à l’électricité du monde et aux petits volcans', () => {
    const world = (gw: number): number =>
      timesWorldElectricity(gw, file.electricity);
    expect(world(totalGigawatts(file))).toBeCloseTo(15.9, 1);
    expect(world(loki!.gigawatts)).toBeCloseTo(2.6, 1);
    const weak = weakestWithin(loki!, file);
    const sum = file.sources
      .slice(-weak)
      .reduce((n, { gigawatts }) => n + gigawatts, 0);
    expect(sum).toBeLessThanOrEqual(loki!.gigawatts);
    expect(
      sum + file.sources[file.sources.length - weak - 1]!.gigawatts
    ).toBeGreaterThan(loki!.gigawatts);
  });

  it('ne prend pas une source anonyme pour « aucun volcan demandé »', () => {
    expect(volcanoNamed(file, undefined)).toBeUndefined();
    expect(volcanoNamed(file, 'Loki Patera')).toBe(loki);
  });

  it('dessine chaque source, sans que la plus forte couvre le globe', () => {
    for (const volcano of file.sources) {
      expect(volcanoDotPx(volcano)).toBeGreaterThanOrEqual(1.5);
      expect(volcanoDotPx(volcano)).toBeLessThan(14);
    }
  });

  it('ne nomme dans la visite que des volcans du relevé', () => {
    const asked = TOUR.steps.flatMap((step) =>
      step.kind === 'showVolcanoes' && 'volcano' in step ? [step.volcano] : []
    );
    expect(asked).toContain('Loki Patera');
    for (const name of asked)
      expect(file.sources.filter((s) => s.name === name)).toHaveLength(1);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import { LEVELS } from './deepSpace';
import { LIGHT_YEARS_PER_PARSEC } from './exoplanets';
import {
  NEIGHBOURHOOD_RADIUS_PC,
  RUNG_IDS,
  rungRadiusPc,
  rungReading,
} from './scaleLadder';

const planets = allBodies(CELESTIAL_CONFIG).filter(
  (b) => b.config.kind === 'planet'
);
const outermostAU = Math.max(
  ...planets.map((b) => b.config.realData?.distanceAU ?? 0)
);

describe('la barre des échelles', () => {
  it('monte des étoiles voisines à l’amas de la Vierge, sans palier qui rétrécit', () => {
    expect(RUNG_IDS).toEqual([
      'neighbourhood',
      'near',
      'galaxy',
      'group',
      'virgo',
    ]);
    const radii = RUNG_IDS.map(rungRadiusPc);
    expect([...radii].sort((a, b) => a - b)).toEqual(radii);
  });

  it('prend le rayon du voisinage dans les données livrées', () => {
    const file = JSON.parse(
      readFileSync('public/assets/sky/neighbours.json', 'utf8')
    ) as {
      source: { neighbours: { maxDistancePc: number } };
      stars: unknown[][];
    };
    expect(NEIGHBOURHOOD_RADIUS_PC).toBe(file.source.neighbours.maxDistancePc);
  });

  it('prend les rayons de l’espace profond des niveaux de la vue', () => {
    for (const level of LEVELS)
      expect(rungRadiusPc(level.id)).toBe(level.radiusPc);
  });

  it('donne le temps de la lumière égal au rayon en années-lumière', () => {
    const reading = rungReading('galaxy', outermostAU);
    expect(reading.radiusPc).toBe(15_000);
    // 1 pc = 3,26156 années-lumière (UAI) : 15 kpc sont 48 923,4 al, donc autant d'années.
    expect(reading.crossingYears).toBeCloseTo(48_923.4, 0);
    expect(reading.crossingYears).toBe(15_000 * LIGHT_YEARS_PER_PARSEC);
  });

  it('rapporte chaque barreau au précédent', () => {
    expect(rungReading('near', outermostAU).ratio).toBe(100);
    expect(rungReading('galaxy', outermostAU).ratio).toBe(30);
    expect(rungReading('group', outermostAU).ratio).toBeCloseTo(66.7, 1);
    expect(rungReading('virgo', outermostAU).ratio).toBe(20);
  });

  it('rapporte le voisinage à l’orbite de la planète la plus lointaine', () => {
    // 5 pc valent 1 031 324 UA ; Neptune est à 30,07 UA : 34 300 fois.
    expect(outermostAU).toBeCloseTo(30.07, 1);
    const ratio = rungReading('neighbourhood', outermostAU).ratio;
    expect(ratio).toBeCloseTo(1_031_324 / outermostAU, -1);
    expect(ratio).toBeGreaterThan(34_200);
    expect(ratio).toBeLessThan(34_400);
  });
});

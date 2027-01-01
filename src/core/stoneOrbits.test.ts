import { readFileSync } from 'node:fs';
import { Body, HelioVector } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import '@/core/timeScale';
import { equatorialToScene } from '@/core/frames';
import TOUR from '@/registry/tours/stones-before-the-fall.json';
import {
  reachesBelt,
  stonePoint,
  stoneYears,
  type StoneOrbit,
  type StoneOrbitFile,
} from './stoneOrbits';

const file = JSON.parse(
  readFileSync('public/assets/meteorites/orbits.json', 'utf8')
) as StoneOrbitFile;
const stone = (id: string): StoneOrbit => file.stones.find((s) => s.id === id)!;

describe('les orbites des pierres filmées', () => {
  // astronomy-engine ne sert ni au générateur ni à la table : c'est la Terre de quelqu'un d'autre.
  it.each(file.stones.map((s) => [s.name, s] as const))(
    '%s : son orbite passe par la Terre à l’instant de la chute',
    (_name, s) => {
      const v = HelioVector(Body.Earth, new Date(s.fell));
      const earth = equatorialToScene(v.x, v.y, v.z);
      const at = stonePoint(s, s.at);
      const miss = Math.hypot(at.x - earth.x, at.y - earth.y, at.z - earth.z);
      expect(miss).toBeLessThan(0.006);
    }
  );

  it('place le point le plus proche et le plus loin aux distances publiées', () => {
    for (const s of file.stones)
      for (const [angle, [published, margin]] of [
        [0, s.nearest],
        [180, s.farthest],
      ] as const) {
        const p = stonePoint(s, angle);
        expect(
          Math.abs(Math.hypot(p.x, p.y, p.z) - published),
          s.name
        ).toBeLessThan(Math.max(margin, 0.002));
      }
  });

  it('dit la même Tcheliabinsk que le JPL : de la ceinture à l’orbite de Vénus', () => {
    const s = stone('chelyabinsk');
    expect(reachesBelt(s, file.belt)).toBe(true);
    expect(Math.abs(s.nearest[0] - 0.723)).toBeLessThan(0.05);
  });
});

describe('les phrases de la visite', () => {
  const captions = TOUR.steps.flatMap((step) =>
    step.kind === 'caption' && step.text ? [step.text.fr] : []
  );
  const said = (part: string): string =>
    captions.find((text) => text.includes(part))!;

  it('montre des pierres du relevé, chacune au jour de sa chute', () => {
    let date = '';
    let shown = 0;
    for (const step of TOUR.steps) {
      if (step.kind === 'jumpToDate') date = step.date!.$date;
      if (step.kind !== 'showStoneOrbit' || step.stone === 'all') continue;
      shown++;
      expect(stone(step.stone!).fell.slice(0, 16)).toBe(date.slice(0, 16));
    }
    expect(shown).toBe(5);
  });

  it('cite les nombres du relevé', () => {
    const reach = file.stones.filter((s) => reachesBelt(s, file.belt)).length;
    expect(said('ensemble')).toContain(
      `${file.stones.length} pierres ensemble. ${reach} d’entre elles`
    );
    expect(said('3,7 ans')).toBeDefined();
    expect(stoneYears(stone('pribram'))).toBeCloseTo(3.7, 1);
    expect(stone('pribram').farthest[0]).toBeGreaterThan(file.belt.toAU);
    expect(said('moins de 10 mois')).toBeDefined();
    const inner = stone('bunburra-rockhole');
    expect(12 * stoneYears(inner)).toBeLessThan(10);
    expect(inner.farthest[0]).toBeLessThan(1.1);
    expect(reachesBelt(stone('almahata-sitta'), file.belt)).toBe(false);
    // « De la région de Mercure jusque près de celle de Jupiter » : leurs distances extrêmes, 0,467 et 4,95 UA.
    const long = stone('sutter-s-mill');
    expect(long.nearest[0]).toBeLessThan(0.467);
    expect(long.farthest[0]).toBeGreaterThan(4.5);
  });
});

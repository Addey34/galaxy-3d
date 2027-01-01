import { describe, expect, it } from 'vitest';
import FILE from '../../public/assets/sea-level/index.json';
import {
  allMelted,
  historyPath,
  historyY,
  iceAgeShown,
  landChange,
  oldestKyr,
  SEA_MAX_M,
  SEA_MIN_M,
  SEA_PLACE_IDS,
  SEA_PLACES,
  seaAt,
  type SeaLevelFile,
} from './seaLevel';

const file = FILE as unknown as SeaLevelFile;

describe('le niveau de la mer (lot 70)', () => {
  it('a les bornes du curseur', () => {
    expect(Math.min(...file.history)).toBe(SEA_MIN_M);
    expect(file.allMelted).toBe(SEA_MAX_M);
    expect(file.firstM).toBe(SEA_MIN_M);
    expect(file.firstM + (file.land.length - 1) * file.stepM).toBe(SEA_MAX_M);
  });

  it("descend au dernier âge glaciaire, et vaut zéro aujourd'hui", () => {
    expect(seaAt(file, 0)).toBe(0);
    expect(seaAt(file, 20)).toBeLessThan(-110);
    expect(seaAt(file, 22.5)).toBeCloseTo(
      (file.history[22]! + file.history[23]!) / 2
    );
    expect(seaAt(file, 5000)).toBe(file.history[oldestKyr(file)]);
  });

  it('gagne des terres quand la mer baisse, et en perd quand elle monte', () => {
    expect(landChange(file, 0)).toBe(0);
    expect(landChange(file, file.iceAge.metres)).toBeGreaterThan(15);
    expect(landChange(file, SEA_MAX_M)).toBeLessThan(-10);
    for (let m = SEA_MIN_M; m < SEA_MAX_M; m++)
      expect(landChange(file, m + 1)).toBeLessThanOrEqual(landChange(file, m));
  });

  it("ne montre les grandes glaces qu'à l'époque où leur contour est connu", () => {
    expect(iceAgeShown({ metres: -125, kyr: null })).toBe(true);
    expect(iceAgeShown({ metres: -60, kyr: null })).toBe(false);
    expect(iceAgeShown({ metres: -118, kyr: 20 })).toBe(true);
    // Un âge glaciaire plus ancien avait d'autres glaces.
    expect(iceAgeShown({ metres: -120, kyr: 630 })).toBe(false);
    expect(allMelted({ metres: 70, kyr: null })).toBe(true);
    expect(allMelted({ metres: 69, kyr: null })).toBe(false);
  });

  it('nomme chaque lieu une fois', () => {
    expect(SEA_PLACES.map(({ id }) => id)).toEqual([...SEA_PLACE_IDS]);
  });

  it('trace la courbe dans sa boîte', () => {
    const points = historyPath(file, 300, 60)
      .slice(1)
      .split('L')
      .map((pair) => pair.split(' ').map(Number));
    expect(points).toHaveLength(file.history.length);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(300);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(60);
    }
    expect(points[0]![0]).toBe(300);
    expect(historyY(file, SEA_MIN_M, 60)).toBe(60);
  });
});

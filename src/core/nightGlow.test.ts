import { describe, expect, it } from 'vitest';
import {
  GLOW_TIERS,
  glowPieces,
  glowStrength,
  glowTierAt,
  glowWeight,
  glowWindowAt,
  glowWindowIsStale,
  lampShare,
  shellShare,
  type GlowTier,
} from './nightGlow';
import type { TileMatrixShape } from './tilePyramid';

const GIBS: TileMatrixShape = {
  columnsAtLevelZero: 10,
  rowsAtLevelZero: 5,
  tileSizePx: 512,
  referenceLevel: 3,
};

const covers = (lat: number, lon: number, tier: GlowTier): void => {
  const pieces = glowPieces(glowWindowAt(lat, lon, tier), GIBS);
  // Une vingtaine de tuiles au plus par fenêtre, aux latitudes habitées.
  expect(pieces.length).toBeLessThanOrEqual(30);
  for (let i = 0; i <= 20; i += 1)
    for (let j = 0; j <= 20; j += 1) {
      const x = i / 20;
      const y = j / 20;
      const hit = pieces.filter(
        (p) =>
          x >= p.x - 1e-9 &&
          x <= p.x + p.width + 1e-9 &&
          y >= p.y - 1e-9 &&
          y <= p.y + p.height + 1e-9
      );
      expect(hit.length, `${lat} ${lon} ${x} ${y}`).toBeGreaterThan(0);
    }
};

describe('la fenêtre de lueur', () => {
  it('est couverte en entier par ses tuiles, à toute latitude et à l’antiméridien', () => {
    for (const [lat, lon] of [
      [40.7, -74],
      [48.86, 2.35],
      [-36.85, 174.76],
      [64.15, -21.94],
      [-17, 179.9],
      [-17, -179.9],
      [0, 0],
    ] as const)
      for (const tier of GLOW_TIERS) covers(lat, lon, tier);
  });

  it('demande peu de tuiles pour une ville', () => {
    expect(glowPieces(glowWindowAt(40.7, -74), GIBS).length).toBeLessThan(5);
  });

  it('garde la même distance au sol dans les deux sens', () => {
    const w = glowWindowAt(60, 10);
    expect(w.widthDeg * Math.cos(Math.PI / 3)).toBeCloseTo(w.heightDeg, 9);
  });

  it('se recentre quand la visée s’en va, pas quand elle tremble', () => {
    const w = glowWindowAt(48.86, 2.35);
    expect(glowWindowIsStale(null, 48.86, 2.35)).toBe(true);
    expect(glowWindowIsStale(w, 48.9, 2.4)).toBe(false);
    expect(glowWindowIsStale(w, 49.3, 2.35)).toBe(true);
    const date = glowWindowAt(-17, 179.95);
    expect(glowWindowIsStale(date, -17, -179.95)).toBe(false);
  });
});

describe('l’allumage', () => {
  it('est nul tant que le Soleil est levé et plein à la fin du crépuscule civil', () => {
    expect(glowStrength(0.2)).toBe(0);
    expect(glowStrength(0)).toBe(0);
    expect(glowStrength(Math.sin((-3 * Math.PI) / 180))).toBeGreaterThan(0.5);
    expect(glowStrength(Math.sin((-6 * Math.PI) / 180))).toBeCloseTo(1, 6);
  });
});

describe('le relais avec la coque des lumières vues de l’orbite', () => {
  it('ne montre jamais les deux à plein, et jamais ni l’une ni l’autre', () => {
    for (let km = 0; km <= 2000; km += 10)
      expect(glowWeight(km) + shellShare(km, true)).toBeCloseTo(1, 12);
    expect(shellShare(3000, true)).toBe(1);
  });

  it('ne laisse pas la caméra traverser une coque allumée (elle est à une vingtaine de km)', () => {
    for (const ready of [true, false])
      for (const km of [0, 10, 20, 30]) expect(shellShare(km, ready)).toBe(0);
    expect(shellShare(500, false)).toBe(1);
  });

  it('élargit la fenêtre avec l’altitude', () => {
    const heights = [2, 100, 600].map((km) => glowTierAt(km).heightDeg);
    expect(heights).toEqual([1.5, 6, 24]);
    expect(glowWindowIsStale(glowWindowAt(48, 2), 48, 2, glowTierAt(100))).toBe(
      true
    );
  });

  it('montre le sol éclairé de près, les lampes de haut', () => {
    expect(lampShare(1)).toBe(0);
    expect(lampShare(400)).toBe(1);
  });
});

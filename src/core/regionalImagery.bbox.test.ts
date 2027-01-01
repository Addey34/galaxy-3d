import { describe, expect, it } from 'vitest';
import {
  coversBounds,
  maxLevelFor,
  finestRegional,
  servingRegional,
  servedByRegion,
  touchesCoverage,
  type RegionalSource,
} from './regionalImagery';
import {
  tileBounds,
  tileIndexAt,
  WMTS_EQUIRECTANGULAR_2x1,
} from './tilePyramid';

/**
 * COUVERTURE PAR EMPRISE (GAL-IMMERSION-003B) : le rectangle de données que publie une mosaïque
 * WMTS de NASA Trek. Les témoins sont le site d'Apollo 11 et le Mars d'Olympus Mons, dont les
 * emprises sont celles des capacités WMTS lues le 2026-11-20 (fiches de jeux de tuiles).
 */
const shape = WMTS_EQUIRECTANGULAR_2x1;

const APOLLO_BBOX: [number, number, number, number] = [
  22.4806483, -0.3193414, 24.459338, 1.6593483,
];
const APOLLO: RegionalSource = {
  coverage: { bbox: APOLLO_BBOX },
  // Niveau 15 de la grille : 256 * 2^16 / 360 pixels par degré.
  publishedPixelsPerDegree: 46_603,
};
const OLYMPUS: RegionalSource = {
  coverage: { bbox: [-136, 12, -124, 24] },
  publishedPixelsPerDegree: 11_650,
};

const around = (lat: number, lon: number, half = 0.0005) => ({
  west: lon - half,
  east: lon + half,
  south: lat - half,
  north: lat + half,
});

describe('couverture par emprise', () => {
  it('couvre le site d’Apollo 11, pas la mer de la Tranquillité alentour (témoins nommés)', () => {
    // Le module Eagle, publié par la source à 0,67416° N, 23,47314° E.
    expect(coversBounds(around(0.67416, 23.47314), APOLLO.coverage)).toBe(true);
    // Le centre de la mare est à ~8,5° N, 31,4° E : bien au-delà des 60 km de la mosaïque.
    expect(coversBounds(around(8.5, 31.4), APOLLO.coverage)).toBe(false);
    expect(touchesCoverage(around(8.5, 31.4), APOLLO.coverage)).toBe(false);
    // Apollo 12, autre mosaïque : hors de celle-ci.
    expect(coversBounds(around(-3.0, -23.4), APOLLO.coverage)).toBe(false);
  });

  it('une tuile à cheval sur un bord n’est pas couverte, mais elle touche', () => {
    const [west, , , north] = APOLLO_BBOX;
    const straddling = {
      west: west - 0.01,
      east: west + 0.01,
      south: north - 0.5,
      north: north - 0.4,
    };
    expect(coversBounds(straddling, APOLLO.coverage)).toBe(false);
    expect(touchesCoverage(straddling, APOLLO.coverage)).toBe(true);
  });

  it('un voisin qui ne la touche que par un bord ne compte pas', () => {
    const [, , east, north] = APOLLO_BBOX;
    const beside = { west: east, east: east + 0.1, south: 0, north: 0.1 };
    const above = { west: 23, east: 23.1, south: north, north: north + 0.1 };
    expect(touchesCoverage(beside, APOLLO.coverage)).toBe(false);
    expect(touchesCoverage(above, APOLLO.coverage)).toBe(false);
  });

  it('une région à emprise ne sert que des tuiles au-delà de la base et entièrement dedans', () => {
    // Niveau 8 de la Lune : la base. Aucune région ne sert un niveau que la base atteint.
    const base = tileIndexAt(8, 0.67416, 23.47314, shape);
    expect(servedByRegion(base, shape, 8, APOLLO)).toBe(false);
    const fine = tileIndexAt(15, 0.67416, 23.47314, shape);
    expect(servedByRegion(fine, shape, 8, APOLLO)).toBe(true);
    // Une tuile de niveau 9 posée sur le bord ouest de la mosaïque la déborde : elle n'est pas
    // servie par elle, mais sa subdivision y est permise (`maxLevelFor` : le niveau de la région).
    const coarse = tileIndexAt(9, 0.7, 22.4806, shape);
    expect(servedByRegion(coarse, shape, 8, APOLLO)).toBe(false);
    expect(maxLevelFor(coarse, shape, 8, APOLLO, 15)).toBe(15);
    // Une tuile de niveau 9 entièrement dans la mosaïque (Apollo 11) est servie.
    expect(
      servedByRegion(tileIndexAt(9, 0.67416, 23.47314, shape), shape, 8, APOLLO)
    ).toBe(true);
    // Loin de la mosaïque : le niveau maximal est celui de la base.
    const away = tileIndexAt(9, 8.5, 31.4, shape);
    expect(maxLevelFor(away, shape, 8, APOLLO, 15)).toBe(8);
  });

  it('la région qui décide du niveau, et celle qui sert la tuile', () => {
    const entries = [OLYMPUS, APOLLO].map((source) => ({ source }));
    const apollo = tileIndexAt(15, 0.67416, 23.47314, shape);
    expect(finestRegional(entries, apollo, shape)?.source).toBe(APOLLO);
    expect(servingRegional(entries, apollo, shape)?.source).toBe(APOLLO);
    // À cheval sur le bord d'Olympus (ouest, -136°) : elle la touche, elle ne la sert pas.
    const edge = tileIndexAt(9, 18, -136, shape);
    expect(finestRegional(entries, edge, shape)?.source).toBe(OLYMPUS);
    expect(servingRegional(entries, edge, shape)).toBe(null);
    // Ailleurs : aucune.
    const away = tileIndexAt(12, -60, 100, shape);
    expect(finestRegional(entries, away, shape)).toBe(null);
    expect(servingRegional([], apollo, shape)).toBe(null);
  });

  it('une image fine posée dans une région : elle se relaient au niveau que la fine commence à servir', () => {
    // La plus large sert de 9 à 12 ; la fine, sur un carreau du niveau 12, sert de 13 à 16.
    const wide = {
      coverage: { bbox: [23, 0, 24, 1] },
      publishedPixelsPerDegree: 6064,
      firstLevel: 9,
    } as const;
    const inside = tileBounds(tileIndexAt(12, 0.67, 23.47, shape), shape);
    const fine = {
      coverage: {
        bbox: [inside.west, inside.south, inside.east, inside.north],
      },
      publishedPixelsPerDegree: 60646,
      firstLevel: 13,
    } as const;
    const entries = [fine, wide].map((source) => ({ source }));
    const at = (level: number, lon = 23.47) =>
      tileIndexAt(level, 0.67, lon, shape);
    expect(servingRegional(entries, at(12), shape)?.source).toBe(wide);
    expect(servingRegional(entries, at(13), shape)?.source).toBe(fine);
    // Un carreau plus large que la fine se subdivise vers elle ; son voisin, hors d'elle, s'arrête au dernier niveau de la plus large.
    expect(finestRegional(entries, at(11), shape)?.source).toBe(fine);
    expect(
      finestRegional(entries, at(12, inside.east + 0.001), shape)?.source
    ).toBe(wide);
  });
});

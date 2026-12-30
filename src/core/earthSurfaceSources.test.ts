import { describe, expect, it } from 'vitest';
import {
  FIRE_PRODUCTS,
  resolveFireSources,
  resolveSeaIceSources,
  resolveSnowSources,
  resolveVegetationSources,
} from './earthSurfaceSources';

const NOW = new Date('2026-12-30T09:00:00Z');
const at = (iso: string): Date => new Date(iso);

describe('images de la NASA pour le sol et les mers', () => {
  it('demande le mois de la scène, à chaque satellite avant de reculer d’un mois', () => {
    const list = resolveVegetationSources(at('2026-07-10T15:00:00Z'), NOW);
    expect(list.slice(0, 4).map((c) => `${c.label} ${c.realDate}`)).toEqual([
      'MODIS Terra 2026-07-01',
      'MODIS Aqua 2026-07-01',
      'VIIRS NOAA-20 2026-07-01',
      'MODIS Terra 2026-06-01',
    ]);
    expect(list.slice(0, 4).map((c) => c.approx)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    // Le mois entier est décrit : le badge ne signale pas d'écart à une scène du 10 juillet.
    expect(list[0]!.product!.validTime).toEqual({
      from: Date.UTC(2026, 6, 1),
      to: Date.UTC(2026, 7, 1),
    });
  });

  it('ne demande jamais un mois ni un jour à venir', () => {
    const future = at('2031-05-05T00:00:00Z');
    expect(resolveSnowSources(future, NOW)[0]!.realDate).toBe('2026-11-01');
    expect(resolveSeaIceSources(future, NOW)[0]!.realDate).toBe('2026-12-28');
    expect(resolveFireSources(future, NOW)[0]!.realDate).toBe('2026-12-29');
  });

  it('écarte un satellite qui n’observait pas encore, et ne rend rien avant le premier', () => {
    const early = resolveFireSources(at('2010-08-05T12:00:00Z'), NOW);
    expect(new Set(early.map((c) => c.label))).toEqual(
      new Set(['MODIS Terra + Aqua'])
    );
    expect(
      resolveSnowSources(at('2000-04-10T00:00:00Z'), NOW).map((c) => c.realDate)
    ).toEqual(['2000-04-01', '2000-03-01']);
    expect(resolveVegetationSources(at('1985-06-01T00:00:00Z'), NOW)).toEqual(
      []
    );
    expect(resolveSeaIceSources(at('2002-05-01T00:00:00Z'), NOW)).toEqual([]);
  });

  it('dit la banquise analysée et le reste observé', () => {
    const scene = at('2026-03-01T12:00:00Z');
    expect(resolveSeaIceSources(scene, NOW)[0]!.product!.kind).toBe('analysis');
    for (const resolve of [
      resolveVegetationSources,
      resolveSnowSources,
      resolveFireSources,
    ])
      expect(resolve(scene, NOW)[0]!.product!.kind).toBe('measurement');
  });

  it('demande une image transparente, à la taille voulue', () => {
    const url = new URL(
      resolveFireSources(at('2026-08-15T00:00:00Z'), NOW, {
        latency: 1,
        stepBack: 0,
        resolution: 4096,
      })[0]!.url
    );
    expect(url.searchParams.get('LAYERS')).toBe(FIRE_PRODUCTS[0]!.layer);
    expect(url.searchParams.get('TRANSPARENT')).toBe('TRUE');
    expect(url.searchParams.get('WIDTH')).toBe('4096');
    expect(url.searchParams.get('HEIGHT')).toBe('2048');
  });
});

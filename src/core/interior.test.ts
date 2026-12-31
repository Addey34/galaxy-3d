import { describe, expect, it } from 'vitest';
import { interiorPages } from '../../scripts/check-source-health.mjs';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import interiors from '@/config/interiorIndex.json';
import {
  interiorStops,
  layerMeasure,
  wedge,
  type Interior,
  type InteriorText,
} from './interior';

const worlds = interiors.worlds as unknown as Record<string, Interior>;
const text: InteriorText = (key, vars = {}) =>
  key === 'interior.percentSign'
    ? '%'
    : `${key.slice(9)} ${Object.values(vars).join(' ')}`;
const km = (v: number) => ({ value: v, unit: 'km' });
const plain = (n: number, d: number) => String(Number(n.toFixed(d)));
const said = (id: string) =>
  worlds[id]!.layers.map((_, i) =>
    layerMeasure(worlds[id]!, i, text, km, plain)
  );

describe('l’intérieur des mondes', () => {
  it('va de la surface au centre, sans couche à l’envers', () => {
    for (const [id, world] of Object.entries(worlds)) {
      const tops = world.layers.map((l) => l.topKm);
      expect(Math.abs(tops[0]! - world.radiusKm), id).toBeLessThan(0.06);
      expect(
        [...tops].sort((a, b) => b - a),
        id
      ).toEqual(tops);
      expect(world.sources.length, id).toBeGreaterThan(0);
    }
  });

  it('donne à chaque planète et à chaque grande lune sa coupe, ou dit qu’il n’y en a pas', () => {
    const known = new Set([...Object.keys(worlds), ...interiors.unmeasured]);
    expect(known.size).toBe(
      Object.keys(worlds).length + interiors.unmeasured.length
    );
    const large = allBodies(CELESTIAL_CONFIG)
      .filter(
        ({ config }) =>
          config.kind === 'planet' ||
          (config.kind === 'moon' && (config.realData?.radiusKm ?? 0) > 190)
      )
      .map(({ name }) => name);
    expect(large.length).toBeGreaterThan(25);
    expect(large.filter((name) => !known.has(name))).toEqual([]);
  });

  it('dit la mesure publiée telle quelle, et une couche déduite comme telle', () => {
    expect(said('mars')).toEqual([
      'thickness range 24 72  km',
      'deducedThickness 1520 km',
      'thickness 150 ± 15 km',
      'radius 1675 ± 30 km',
      'radius 613 ± 67 km',
    ]);
    expect(said('titan')[1]).toBe('thickness 378 (−150, +151) km');
    expect(said('callisto')[0]).toBe('thickness max 350 km');
    expect(said('enceladus')[2]).toBe('deducedRadius 191 km');
    expect(said('saturn')[1]).toBe('percent 60% 36200 km');
  });

  it('donne au guetteur des sources un mot à chercher sur chaque page', () => {
    const pages = interiorPages();
    expect(pages.length).toBeGreaterThan(20);
    for (const { word } of pages) expect(word.length).toBeGreaterThan(1);
  });

  it('convertit sans inventer de précision', () => {
    const miles = (v: number) => ({ value: v * 0.621371, unit: 'mi' });
    expect(layerMeasure(worlds['mars']!, 3, text, miles, plain)).toBe(
      'radius 1040 ± 18.6 mi'.replace('18.6', '19')
    );
  });

  it('pose un bord net sauf là où la publication le dit étalé', () => {
    const earth = interiorStops(worlds['earth']!);
    expect(earth).toHaveLength(6);
    expect(earth[0]!.offset).toBe(earth[1]!.offset);
    const [inner, outer] = interiorStops(worlds['jupiter']!);
    expect(inner!.offset).toBeCloseTo(0.63, 3);
    expect(outer!.offset).toBeCloseTo(0.75, 3);
    for (const world of Object.values(worlds)) {
      const offsets = interiorStops(world).map((s) => s.offset);
      expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
    }
  });

  it('dessine une part à l’échelle, la pointe au centre', () => {
    const w = wedge(100);
    expect(w.height).toBe(100);
    expect(w.outline.startsWith(`M${w.apexX} 100L0 `)).toBe(true);
    expect(w.arc(0.5)).toContain('A50 50 ');
  });
});

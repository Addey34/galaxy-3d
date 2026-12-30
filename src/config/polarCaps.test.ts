import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  hasPolarHeights,
  parsePolarHeights,
  POLAR_CAPS,
  polarImageUrl,
} from './polarCaps';
import { impactPointsOf, landingSitesOf } from './landingSites';
import {
  fromPolarPlane,
  polarTileSpanKm,
  toPolarPlane,
} from '@/core/polarGrid';

const manifestOf = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(`public/${path}`, 'utf-8'));

describe('les calottes polaires livrées', () => {
  it('une par pôle de la Lune, et le manifeste dit le même pôle que la fiche', () => {
    expect(POLAR_CAPS.map((cap) => cap.id).sort()).toEqual([
      'moon-north',
      'moon-south',
    ]);
    for (const cap of POLAR_CAPS) {
      const heights = parsePolarHeights(manifestOf(cap.relief.manifestPath));
      expect(heights.grid.pole, cap.id).toBe(cap.pole);
      expect(cap.imagery.template).toContain(
        cap.pole === 'south' ? '/SP/' : '/NP/'
      );
      expect(cap.relief.title).toContain(cap.pole === 'south' ? '85S' : '85N');
    }
  });

  it('l’image et le relief couvrent tout le disque dessiné', () => {
    for (const cap of POLAR_CAPS) {
      const heights = parsePolarHeights(manifestOf(cap.relief.manifestPath));
      for (let level = heights.grid.baseLevel; level <= 8; level += 1)
        expect(heights.withinKm.get(level)).toBeGreaterThan(cap.outerRadiusKm);
      expect(hasPolarHeights(heights, { level: 9, row: 32, column: 32 })).toBe(
        true
      );
      expect(hasPolarHeights(heights, { level: 9, row: 0, column: 32 })).toBe(
        false
      );
    }
  });

  it('ramène l’indice de la calotte à celui de la grille publiée', () => {
    const cap = POLAR_CAPS.find((c) => c.id === 'moon-south')!;
    const { grid } = parsePolarHeights(manifestOf(cap.relief.manifestPath));
    // Témoin : au niveau 4, les quatre tuiles qui se touchent au pôle sont 7 et 8 chez Trek.
    expect(polarImageUrl(cap, grid, { level: 4, row: 0, column: 1 })).toContain(
      '/4/7/8.png'
    );
    expect(polarTileSpanKm(grid, cap.imagery.maxLevel)).toBeCloseTo(1.07, 2);
  });

  it('refuse un manifeste à moitié écrit', () => {
    const whole = manifestOf(POLAR_CAPS[0]!.relief.manifestPath);
    expect(() => parsePolarHeights(whole)).not.toThrow();
    for (const [key, value] of [
      ['directory', '../ailleurs'],
      ['tileOrigin', 'http://exemple.org/x'],
      ['apron', 0],
      ['levels', []],
      ['grid', { ...(whole.grid as object), pole: 'est' }],
      ['tone', { ...(whole.tone as object), gains: 'AAAA' }],
    ] as const)
      expect(
        () => parsePolarHeights({ ...whole, [key]: value }),
        key
      ).toThrow();
  });

  /** La finesse annoncée sur une fiche de site vient des images du globe : sous une calotte, elle serait fausse. */
  it('aucun site d’atterrissage de la Lune n’est sous une calotte', () => {
    const sites = [...landingSitesOf('moon'), ...impactPointsOf('moon')];
    expect(sites.length).toBeGreaterThan(10);
    for (const cap of POLAR_CAPS) {
      const { grid } = parsePolarHeights(manifestOf(cap.relief.manifestPath));
      for (const site of sites) {
        const p = toPolarPlane(grid, site.lat, site.lon);
        expect(Math.hypot(p.x, p.y), site.name).toBeGreaterThan(
          cap.outerRadiusKm
        );
      }
    }
  });

  it('le nord et le sud tournent en sens contraire, vus d’au-dessus', () => {
    const [north, south] = (['north', 'south'] as const).map(
      (pole) =>
        parsePolarHeights(
          manifestOf(
            POLAR_CAPS.find((c) => c.pole === pole)!.relief.manifestPath
          )
        ).grid
    );
    expect(fromPolarPlane(north!, 50, 0).longitudeDeg).toBeCloseTo(90, 6);
    expect(fromPolarPlane(south!, 50, 0).longitudeDeg).toBeCloseTo(90, 6);
    expect(fromPolarPlane(north!, 0, -50).longitudeDeg).toBeCloseTo(0, 6);
    expect(fromPolarPlane(south!, 0, 50).longitudeDeg).toBeCloseTo(0, 6);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  hasPolarHeights,
  parsePolarHeights,
  POLAR_CAPS,
  polarImageUrl,
} from './polarCaps';
import { impactPointsOf, landingSitesOf } from './landingSites';
import { POLAR_CAP_PRODUCTS, TILESET_PRODUCTS } from '@/registry/products';
import {
  fromPolarPlane,
  polarTileSpanKm,
  toPolarPlane,
} from '@/core/polarGrid';

const manifestOf = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(`public/${path}`, 'utf-8'));

describe('les calottes polaires livrées', () => {
  it('la fiche et le manifeste disent le même pôle, et l’image en vient', () => {
    expect(POLAR_CAPS.length).toBeGreaterThan(0);
    for (const cap of POLAR_CAPS) {
      const heights = parsePolarHeights(manifestOf(cap.relief.manifestPath));
      expect(cap.id).toBe(`${cap.body}-${cap.pole}`);
      expect(heights.grid.pole, cap.id).toBe(cap.pole);
      if (cap.imagery.template) {
        expect(cap.imagery.template).toContain(
          cap.pole === 'south' ? '/SP/' : '/NP/'
        );
        expect(heights.imageUrl, cap.id).toBeNull();
      } else
        expect(
          polarImageUrl(cap, heights, { level: 2, row: 1, column: 3 })
        ).toMatch(new RegExp(`/${cap.id}/[0-9a-f]+/2/1/3\\.jpg$`));
      if (cap.body === 'moon')
        expect(cap.relief.title).toContain(
          cap.pole === 'south' ? '85S' : '85N'
        );
    }
  });

  it('l’image et le relief couvrent tout le disque dessiné', () => {
    for (const cap of POLAR_CAPS) {
      const heights = parsePolarHeights(manifestOf(cap.relief.manifestPath));
      const { grid } = heights;
      // Le disque tient dans les 2 x 2 tuiles de base.
      expect(polarTileSpanKm(grid, grid.baseLevel), cap.id).toBeGreaterThan(
        cap.outerRadiusKm
      );
      expect(heights.withinKm.get(heights.coarsest), cap.id).toBeGreaterThan(
        cap.outerRadiusKm
      );
      if (cap.body !== 'moon') continue;
      for (let level = grid.baseLevel; level <= 8; level += 1)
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
    const heights = parsePolarHeights(manifestOf(cap.relief.manifestPath));
    const { grid } = heights;
    // Témoin : au niveau 4, les quatre tuiles qui se touchent au pôle sont 7 et 8 chez Trek.
    expect(
      polarImageUrl(cap, heights, { level: 4, row: 0, column: 1 })
    ).toContain('/4/7/8.png');
    expect(polarTileSpanKm(grid, cap.imagery.maxLevel)).toBeCloseTo(1.07, 2);
  });

  /** Une calotte tirée du globe EST la mosaïque du globe : même titre, même finesse, même luminosité, ou la couture se verrait. */
  it('une image reprise du globe garde le titre, les droits et la finesse de sa mosaïque', () => {
    const recut = POLAR_CAP_PRODUCTS.filter((cap) => cap.imagery.fromTileset);
    expect(recut.length).toBeGreaterThan(0);
    for (const cap of recut) {
      const source = TILESET_PRODUCTS.find(
        (set) => set.id === cap.imagery.fromTileset
      )!;
      expect(source.body, cap.id).toBe(cap.body);
      expect(cap.imagery.title).toBe(source.title);
      expect(cap.imagery.acquired).toEqual(source.acquired);
      expect(cap.imagery.tone).toBeUndefined();
      if (source.rights === 'notice') expect(cap.rights).toBe('notice');
      const credits = cap.providers.map((p) => p.name);
      for (const provider of source.providers)
        expect(credits, cap.id).toContain(provider.name);
      const { grid } = parsePolarHeights(manifestOf(cap.relief.manifest));
      const metres = (polarTileSpanKm(grid, cap.imagery.maxLevel) * 1000) / 256;
      const { matrix, maxLevel } = source.service;
      const degrees =
        360 / (matrix.columnsAtLevelZero * 2 ** maxLevel * matrix.tileSizePx);
      expect(
        metres / ((degrees * Math.PI * grid.radiusKm * 1000) / 180),
        cap.id
      ).toBeCloseTo(1, 1);
    }
  });

  it('refuse un manifeste à moitié écrit', () => {
    const whole = manifestOf(
      POLAR_CAPS.find((cap) => cap.id === 'moon-south')!.relief.manifestPath
    );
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
    for (const cap of POLAR_CAPS.filter((c) => c.body === 'moon')) {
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
            POLAR_CAPS.find((c) => c.id === `moon-${pole}`)!.relief.manifestPath
          )
        ).grid
    );
    expect(fromPolarPlane(north!, 50, 0).longitudeDeg).toBeCloseTo(90, 6);
    expect(fromPolarPlane(south!, 50, 0).longitudeDeg).toBeCloseTo(90, 6);
    expect(fromPolarPlane(north!, 0, -50).longitudeDeg).toBeCloseTo(0, 6);
    expect(fromPolarPlane(south!, 0, 50).longitudeDeg).toBeCloseTo(0, 6);
  });
});

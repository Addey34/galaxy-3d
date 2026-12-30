import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { polarTileNearestKm } from '@/core/polarGrid';
import { POLAR_CAP_PRODUCTS } from '@/registry/products';
// @ts-expect-error : script .mjs sans déclaration de types
import * as check from '../../scripts/check-asset-origin.mjs';

const { buildingTiles, compareFiles, polarTiles } = check;

describe('garde de l’origine des gros fichiers', () => {
  const local = new Map([
    ['assets/textures/a.jpg', 10],
    ['assets/ephemerides/b.bin', 20],
  ]);

  it('ne dit rien quand tout est là avec la même taille', () => {
    expect(compareFiles(local, new Map(local))).toEqual([]);
  });

  it('nomme un fichier absent de l’origine', () => {
    const remote = new Map([['assets/textures/a.jpg', 10]]);
    expect(compareFiles(local, remote)).toEqual([
      "absent de l'origine : assets/ephemerides/b.bin",
    ]);
  });

  it('nomme une texture réécrite sous le même nom mais pas recopiée', () => {
    const remote = new Map([
      ['assets/textures/a.jpg', 9],
      ['assets/ephemerides/b.bin', 20],
    ]);
    expect(compareFiles(local, remote)).toEqual([
      "taille 9 sur l'origine, 10 dans la build : assets/textures/a.jpg",
    ]);
  });

  it('attend les tuiles de calotte que le cuiseur a écrites, ni plus ni moins', () => {
    for (const product of POLAR_CAP_PRODUCTS) {
      const manifest = JSON.parse(
        readFileSync(`public/${product.relief.manifest}`, 'utf-8')
      );
      const tiles: [string, number][] = polarTiles(manifest);
      expect(tiles.length).toBe(manifest.tiles + (manifest.images?.tiles ?? 0));
      expect(tiles.reduce((sum, [, size]) => sum + size, 0)).toBe(
        manifest.bytes + (manifest.images?.bytes ?? 0)
      );
      const within = new Map<number, number>(
        manifest.levels.map((l: { level: number; withinKm: number }) => [
          l.level,
          l.withinKm,
        ])
      );
      for (const [path] of tiles) {
        const [level, row, column] = path
          .replace(/\.\w+$/, '')
          .split('/')
          .slice(-3)
          .map(Number) as [number, number, number];
        expect(
          polarTileNearestKm(manifest.grid, { level, row, column })
        ).toBeLessThan(
          path.endsWith('.jpg') ? manifest.images.outerKm : within.get(level)!
        );
      }
    }
  });

  it('attend chaque tuile d’immeubles qu’un manifeste annonce, à sa taille', () => {
    expect(
      buildingTiles({
        directory: 'assets/buildings/ville/abc',
        zoom: 14,
        tiles: [{ column: 3, row: 5, buildings: 2, bytes: 70 }],
      })
    ).toEqual([['assets/buildings/ville/abc/14/3/5.bin', 70]]);
  });
});

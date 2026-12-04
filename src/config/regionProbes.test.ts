import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  bakedTileProbes,
  bakedTilesets,
} from '../../scripts/check-production.mjs';
import { regionProbes } from '../../scripts/region-probes.mjs';

/**
 * LES TUILES-TÉMOINS D'UNE RÉGION (GAL-REGIONAL-EXPLORATION-001) : choisies parmi les tuiles
 * ÉCRITES, au plus petit et au plus grand niveau écrits, la plus proche du centre ; et chaque
 * manifeste livré en porte, concordantes avec son inventaire.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const path = (level: number, row: number, column: number) => ({
  path: `default/galaxy-eq2x1/${level}/${row}/${column}.jpg`,
});

describe('regionProbes', () => {
  it('rend le plus petit et le plus grand niveau, la tuile la plus proche du centre', () => {
    // Niveau 10 : tuiles de 0,17578125° ; centre à (lat 0, lon 0) → ligne 512, colonne 1024 (0 est au bord).
    const objects = [
      path(10, 511, 1023),
      path(10, 512, 1024),
      path(10, 300, 900),
      path(12, 2047, 4095),
      path(12, 2048, 4096),
    ];
    const probes = regionProbes(objects, [-0.1, -0.1, 0.1, 0.1]);
    expect(probes).toHaveLength(2);
    expect(probes[0]!.level).toBe(10);
    expect(probes[1]!.level).toBe(12);
    // Les quatre tuiles autour du point (0, 0) sont à égale distance : la plus petite ligne puis colonne gagne.
    expect(probes[0]).toEqual({ level: 10, row: 511, column: 1023 });
    expect(probes[1]).toEqual({ level: 12, row: 2047, column: 4095 });
  });

  it('ne choisit jamais une tuile absente de la liste, même quand le centre en tombe dans une', () => {
    // Le centre est dans la tuile (10, 512, 1024) mais elle n'est pas écrite : une autre est choisie.
    const probes = regionProbes(
      [path(10, 515, 1030), path(11, 1024, 2048)],
      [0, -0.05, 0.05, 0]
    );
    expect(probes[0]).toEqual({ level: 10, row: 515, column: 1030 });
    expect(probes[1]).toEqual({ level: 11, row: 1024, column: 2048 });
  });

  it('un seul niveau écrit : les deux témoins sont à ce niveau', () => {
    const probes = regionProbes([path(12, 5, 6)], [-1, -1, 1, 1]);
    expect(probes).toEqual([
      { level: 12, row: 5, column: 6 },
      { level: 12, row: 5, column: 6 },
    ]);
  });

  it('refuse une liste vide ou un chemin illisible', () => {
    expect(() => regionProbes([], [0, 0, 1, 1])).toThrow(/aucune tuile/);
    expect(() => regionProbes([{ path: 'x.jpg' }], [0, 0, 1, 1])).toThrow(
      /illisible/
    );
  });
});

describe('les manifestes régionaux livrés', () => {
  const imagery = resolve(ROOT, 'public/assets/imagery');
  const regional = readdirSync(imagery)
    .map((id) => ({ id, file: resolve(imagery, id, 'manifest.json') }))
    .filter((r) => existsSync(r.file))
    .map((r) => ({ ...r, manifest: JSON.parse(readFileSync(r.file, 'utf8')) }))
    .filter((r) => r.manifest.region);

  it('il y en a', () => {
    expect(regional.length).toBeGreaterThan(1);
  });

  for (const { id, manifest } of regional) {
    // Apollo 11 a été cuit avant ces témoins et n'est pas recuit : sa sonde reste celle du centre.
    if (!manifest.region.probes) continue;
    it(`${id} : les témoins sont des tuiles de l'inventaire, aux niveaux extrêmes écrits`, () => {
      const inventory = resolve(
        ROOT,
        `scripts/pending-publication/${id}/objects.json`
      );
      if (!existsSync(inventory)) return;
      const objects = (
        JSON.parse(readFileSync(inventory, 'utf8')) as {
          objects: Array<{ path: string }>;
        }
      ).objects;
      const published = new Set(objects.map((o) => o.path));
      const probes = manifest.region.probes as Array<{
        level: number;
        row: number;
        column: number;
      }>;
      for (const p of probes)
        expect(
          published.has(
            `default/galaxy-eq2x1/${p.level}/${p.row}/${p.column}.jpg`
          )
        ).toBe(true);
      expect(probes).toEqual(regionProbes(objects, manifest.region.bbox));
      const written = manifest.region.writtenLevels as number[];
      expect(probes[0]!.level).toBe(Math.min(...written));
      expect(probes[1]!.level).toBe(Math.max(...written));
    });
  }
});

describe('le chemin RÉEL de check-production (bakedTilesets) sonde des tuiles écrites', () => {
  // Le premier passage de ce lot passait `region` entier à bakedTileProbes dans un test, alors que
  // l'appelant de production n'en recopiait que bbox et levels : Apollo 14 et 16 étaient sondées au
  // centre, tuile absente, sur l'origine réelle (HTTP 404). Ce test passe par la même fonction.
  const sets = bakedTilesets().filter((set) => set.region?.probes);
  it('il y a des jeux à sondes désignées', () => {
    expect(sets.length).toBeGreaterThanOrEqual(9);
  });
  for (const set of sets) {
    it(`${set.id} : la première et la dernière sondes sont des objets de l'inventaire`, () => {
      const inventory = resolve(
        ROOT,
        `scripts/pending-publication/${set.id}/objects.json`
      );
      if (!existsSync(inventory)) return;
      const published = new Set(
        (
          JSON.parse(readFileSync(inventory, 'utf8')) as {
            objects: Array<{ path: string }>;
          }
        ).objects.map((o) => o.path)
      );
      const [first, last] = bakedTileProbes(set);
      for (const probe of [first!, last!]) {
        const tail = /\/(default\/galaxy-eq2x1\/\d+\/\d+\/\d+\.jpg)$/.exec(
          probe.url
        )![1]!;
        expect(published.has(tail), probe.url).toBe(true);
      }
    });
  }
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ALREADY_PUBLISHED,
  BUNDLES,
  buildBundle,
} from '../../scripts/regional-publication-bundle.mjs';

/**
 * LES PAQUETS DE PUBLICATION DES RÉGIONS (GAL-REGIONAL-EXPLORATION-001, puis lot 6) : additifs, dérivés
 * des inventaires du cuiseur, des manifestes et des fiches ; le fichier commité ne dérive pas.
 */
const ROOT = resolve(import.meta.dirname, '../..');

describe.each(BUNDLES)('paquet de publication %s', (id) => {
  const bundle = buildBundle(id);

  it('le fichier commité est celui que les inventaires, manifestes et fiches produisent', () => {
    const committed = readFileSync(
      resolve(ROOT, `scripts/pending-publication/${id}/bundle.json`),
      'utf8'
    );
    expect(committed).toBe(`${JSON.stringify(bundle, null, 2)}\n`);
  });

  it('est additif : des répertoires hachés distincts, jamais ceux d’une publication antérieure', () => {
    expect(bundle.additive).toBe(true);
    const destinations = bundle.regions.map((r) => r.destination);
    expect(new Set(destinations).size).toBe(destinations.length);
    for (const r of bundle.regions) {
      expect(ALREADY_PUBLISHED.has(r.id), r.id).toBe(false);
      expect(r.destination).toBe(`assets/imagery/${r.id}/${r.hash}/`);
      expect(r.hash).toMatch(/^[0-9a-f]{12}$/);
      expect(r.mime).toBe('image/jpeg');
    }
  });

  it('les totaux sont la somme des régions, et les niveaux comptent toutes les tuiles', () => {
    expect(bundle.totals.regions).toBe(bundle.regions.length);
    expect(bundle.totals.objects).toBe(
      bundle.regions.reduce((n, r) => n + r.count, 0)
    );
    expect(bundle.totals.bytes).toBe(
      bundle.regions.reduce((n, r) => n + r.totalBytes, 0)
    );
    for (const r of bundle.regions)
      expect(Object.values(r.tilesPerLevel).reduce((a, b) => a + b, 0)).toBe(
        r.count
      );
  });

  it('chaque région porte son crédit et ses droits', () => {
    for (const r of bundle.regions) {
      expect(r.credit.length, r.id).toBeGreaterThan(0);
      expect(r.rights, r.id).toBeTruthy();
    }
  });
});

describe('le partage entre les paquets', () => {
  const ids = BUNDLES.map((id) => buildBundle(id).regions.map((r) => r.id));

  it('aucune région dans deux paquets, aucune région de la recette hors de tout paquet', () => {
    const recipe = JSON.parse(
      readFileSync(resolve(ROOT, 'scripts/imagery-tile-targets.json'), 'utf8')
    ) as { targets: Record<string, { region?: boolean }> };
    const expected = Object.entries(recipe.targets)
      .filter(([id, t]) => t.region && !ALREADY_PUBLISHED.has(id))
      .map(([id]) => id);
    expect(ids.flat().sort()).toEqual(expected.sort());
  });

  it('le premier paquet, déjà en ligne, garde ses neuf régions, Apollo 11 restant à son propre paquet', () => {
    expect(ids[0]).toEqual([
      'mars-ctx-murray-v01-gale-5m',
      'mars-ctx-murray-v01-jezero-5m',
      'mars-ctx-murray-v01-melas-5m',
      'mars-ctx-murray-v01-olympus-5m',
      'moon-lroc-nac-apollo12-5m',
      'moon-lroc-nac-apollo14-5m',
      'moon-lroc-nac-apollo15-5m',
      'moon-lroc-nac-apollo16-5m',
      'moon-lroc-nac-apollo17-5m',
    ]);
  });
});

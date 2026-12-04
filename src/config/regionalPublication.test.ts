import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ALREADY_PUBLISHED,
  buildBundle,
} from '../../scripts/regional-publication-bundle.mjs';

/**
 * LE PAQUET DE PUBLICATION DES RÉGIONS (GAL-REGIONAL-EXPLORATION-001) : un seul, additif, dérivé
 * des inventaires du cuiseur, des manifestes et des fiches ; le fichier commité ne dérive pas.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const bundle = buildBundle();

describe('paquet de publication régional', () => {
  it('le fichier commité est celui que les inventaires, manifestes et fiches produisent', () => {
    const committed = readFileSync(
      resolve(
        ROOT,
        'scripts/pending-publication/regional-exploration-001/bundle.json'
      ),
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

  it('couvre les neuf régions du lot, Apollo 11 restant à son propre paquet', () => {
    expect(bundle.regions.map((r) => r.id)).toEqual([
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

  it('chaque région porte son crédit et ses droits', () => {
    for (const r of bundle.regions) {
      expect(r.credit.length, r.id).toBeGreaterThan(0);
      expect(r.rights, r.id).toBeTruthy();
    }
  });
});

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { TIERS } from '../core/textureLadder';

/**
 * LA MÉTADONNÉE D'UNE TEXTURE DIT LE PALIER QU'ON LIVRE (GAL-SURFACE-COVERAGE-002).
 *
 * `lineage.maxQuality` d'une fiche de texture est un champ DÉCLARATIF : rien ne le lit à
 * l'exécution, donc rien ne le voyait périmer. Encelade, Rhéa et Io le déclaraient à 1k ou 2k
 * alors que leurs fichiers 8k étaient livrés depuis le lot 16 : la fiche disait moins que ce
 * que le visiteur reçoit. Cette garde confronte le champ aux fichiers du disque (le plus fin
 * palier présent) pour TOUTE fiche livrée, au lieu de corriger trois valeurs à la main.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FICHES = join(ROOT, 'src/registry/products/textures');
const TEXTURES = join(ROOT, 'public/assets/textures');

interface Fiche {
  id: string;
  body: string;
  layer: string;
  shipped?: boolean;
  lineage?: { maxQuality?: string };
}

export function finestShippedTier(
  body: string,
  layer: string,
  exists: (path: string) => boolean
): string | null {
  let finest: string | null = null;
  for (const tier of TIERS)
    if (exists(join(TEXTURES, body, `${body}_${layer}_${tier}.jpg`)))
      finest = tier;
  return finest;
}

function loadFiches(): Fiche[] {
  return readdirSync(FICHES)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(FICHES, f), 'utf8')) as Fiche)
    .filter((f) => f.shipped === true && f.lineage?.maxQuality);
}

describe('lineage.maxQuality contre les fichiers livrés', () => {
  const fiches = loadFiches();

  it('couvre des fiches (la garde ne passe pas à vide)', () => {
    expect(fiches.length).toBeGreaterThanOrEqual(8);
  });

  it.each(fiches.map((f) => [f.id, f] as const))(
    '%s : le champ égale le palier le plus fin présent sur le disque',
    (_id, fiche) => {
      const finest = finestShippedTier(fiche.body, fiche.layer, existsSync);
      expect(finest, `aucun fichier livré pour ${fiche.id}`).not.toBeNull();
      expect(fiche.lineage!.maxQuality).toBe(finest);
    }
  );

  it('falsifiée : une fiche qui déclare moins que le disque est refusée', () => {
    const fake = (p: string) => /_(1k|2k|4k|8k)\.jpg$/.test(p);
    expect(finestShippedTier('x', 'surface', fake)).toBe('8k');
    const only2k = (p: string) => /_(1k|2k)\.jpg$/.test(p);
    expect(finestShippedTier('x', 'surface', only2k)).toBe('2k');
    expect(finestShippedTier('x', 'surface', () => false)).toBeNull();
  });
});

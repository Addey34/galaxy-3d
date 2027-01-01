#!/usr/bin/env node
/* global console, process */
/**
 * LES FICHES DES RÉGIONS CUITES (GAL-REGIONAL-EXPLORATION-001) : une fiche de jeu de tuiles par cible
 * de `scripts/imagery-tile-targets.json` qui porte un bloc `fiche`, écrite sous
 * `src/registry/products/tilesets/<id>.json` à partir de la recette ET du manifeste que le cuiseur a
 * écrit (`public/assets/imagery/<id>/manifest.json`) : l'emprise, le répertoire haché, les niveaux
 * servis et la finesse publiée ne sont jamais recopiés à la main.
 *
 *   node scripts/generate-regional-fiches.mjs [--check]
 *
 * `--check` ne touche à rien et sort en code 1 si une fiche livrée diffère de ce que produirait la
 * recette et le manifeste. Une cible sans bloc `fiche` (Apollo 11, livrée avant ce générateur) est
 * laissée telle quelle. Le texte éditorial (titre, liens, crédits, droits) est dans la recette, seul
 * propriétaire ; la forme est celle du schéma `src/registry/schema/product.ts`, que la suite de tests
 * confronte à chaque fiche.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RECIPE = join(ROOT, 'scripts', 'imagery-tile-targets.json');
const FICHES = join(ROOT, 'src', 'registry', 'products', 'tilesets');
const ORIGIN = 'https://galaxy-data.adrianguichard.dev';
const SITE = 'https://galaxy.adrianguichard.dev';
const check = process.argv.includes('--check');

const round = (value, digits) => Number(value.toFixed(digits));

export function buildFiche(id, target, manifest) {
  const fiche = target.fiche;
  const [west, south, east, north] = manifest.region.bbox;
  // Une emprise de TUILES (`region.fill`) s'écrit exacte : arrondie au millionième, elle ne contiendrait plus ses propres tuiles de bord.
  const digits = manifest.region.fill ? 9 : 6;
  return {
    $schema: '../../schema/product.schema.json',
    id,
    type: 'tileset',
    body: target.body,
    title: fiche.title,
    providerId: 'galaxy-data-tiles',
    regional: true,
    // Seule base COLORÉE parmi les mondes servis ici : ses photos grises lui prennent sa teinte (`core/toneMatch`).
    ...(target.body === 'mars' ? { tintFromBase: true } : {}),
    coverage: {
      bbox: [west, south, east, north].map((v) => round(v, digits)),
    },
    mission: fiche.mission,
    instrument: fiche.instrument,
    service: {
      template: `${ORIGIN}/assets/imagery/${id}/${manifest.hash}/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.jpg`,
      style: 'default',
      tileMatrixSet: 'galaxy-eq2x1',
      format: 'image/jpeg',
      matrix: manifest.matrix,
      // Le premier niveau que le cuiseur a ÉCRIT, jamais un nombre de la recette : une fiche qui annonçait un
      // niveau absent faisait demander une tuile qui n'existe pas (Gale : un 404 au niveau 8, GAL-MISSION-
      // EXPLORATION-002). Les niveaux écrits sont ceux du manifeste, `region.levels`.
      minLevel: Math.min(...manifest.region.levels),
      maxLevel: manifest.maxLevel,
    },
    publishedPixelsPerDegree:
      fiche.publishedPixelsPerDegree ??
      round(manifest.source.pixelsPerDegree, 2),
    acquired: {
      interval: fiche.acquired,
      ...(fiche.acquiredBasis ? { basis: fiche.acquiredBasis } : {}),
    },
    license: 'other',
    rights: fiche.rights,
    links: [
      { rel: 'license', href: fiche.licenseHref },
      {
        rel: 'describedby',
        href: `${SITE}/assets/imagery/${id}/manifest.json`,
      },
      ...fiche.via.map((href) => ({ rel: 'via', href })),
    ],
    providers: [
      { name: 'Galaxy', roles: ['host'], url: `${SITE}/` },
      ...fiche.providers,
    ],
    verified: fiche.verified,
  };
}

/** Les fiches attendues, `[id, fiche]`, d'après la recette et les manifestes (la suite de tests les confronte aux fiches livrées). */
export function expectedFiches() {
  const recipe = JSON.parse(readFileSync(RECIPE, 'utf8'));
  const out = [];
  for (const [id, target] of Object.entries(recipe.targets)) {
    if (!target.region || !target.fiche) continue;
    const manifestPath = join(
      ROOT,
      'public',
      'assets',
      'imagery',
      id,
      'manifest.json'
    );
    if (!existsSync(manifestPath))
      throw new Error(`${id} : pas de manifeste, lancer le cuiseur`);
    out.push([
      id,
      buildFiche(id, target, JSON.parse(readFileSync(manifestPath, 'utf8'))),
    ]);
  }
  return out;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let drift = 0;
  let written = 0;
  for (const [id, fiche] of expectedFiches()) {
    const text = `${JSON.stringify(fiche, null, 2)}
`;
    const path = join(FICHES, `${id}.json`);
    if (check) {
      if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
        console.error(`${id} : la fiche diffère de la recette et du manifeste`);
        drift += 1;
      }
      continue;
    }
    writeFileSync(path, text);
    written += 1;
  }
  if (check) {
    if (drift) process.exit(1);
    console.log('fiches régionales à jour');
  } else console.log(`${written} fiche(s) écrite(s)`);
}

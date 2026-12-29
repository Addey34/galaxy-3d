#!/usr/bin/env node
/* global console, fetch, process */
/**
 * L'INVENTAIRE DES MANQUES, DÉRIVÉ DU DÉPÔT (lot 22).
 *
 *   pnpm inventory:gaps            relevé lisible
 *   pnpm inventory:gaps --json     le même relevé, en JSON
 *   pnpm inventory:gaps --absent   les mondes et les engins ABSENTS : la liste d'Horizons (une requête) moins le nôtre
 *
 * POURQUOI ce script existe : `docs/private/ROADMAP.md` a menti une journée entière parce qu'il
 * RECOPIAIT un état. Aucun nombre de la roadmap ne se recopie plus : il se lit ici. Corps par
 * corps, ce que chacun a et n'a pas — binaire Horizons et son pas, paliers de texture livrés,
 * modèle de forme, jeu de tuiles, champ de hauteurs, faits sourcés et raisons rédigées, page
 * d'atterrissage, vignette — puis la même chose pour les sondes et les objets interstellaires,
 * avec ce qui leur est applicable.
 *
 * **Il ne décide rien, il décrit.** La règle des paliers vit dans `src/core/textureLadder.ts`,
 * celle des faits dans `src/core/bodyFacts.ts`, la file de travail dans `docs/private/VISION.md`
 * § « La file de travail ». Ce script les interroge par `ssrLoadModule`, comme
 * `scripts/compute-reflex-factor.mjs` et `scripts/validate-against-horizons.mjs` : une copie
 * dériverait du lecteur, et c'est exactement l'écart que personne ne voit.
 *
 * La garde est `src/config/inventoryGaps.test.ts`, dans `pnpm verify` : elle exige que le relevé
 * couvre le catalogue ENTIER, donc un corps qui en sortirait rend le test rouge.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  absentFrom,
  HORIZONS_LIST_URL,
  horizonsRows,
} from './lib/horizons-list.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const asJson = process.argv.includes('--json');

if (process.argv.includes('--absent')) {
  await reportAbsent();
  process.exit(0);
}

/** Les codes Horizons que Galaxy montre : cibles de la validation (mondes) et identifiants NAIF (engins). */
function knownCodes() {
  const json = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
  const codes = Object.values(json('scripts/validation-targets.json').targets)
    .map(({ command }) => Number(command))
    .filter(Number.isInteger);
  const craft = 'src/registry/spacecraft';
  for (const name of readdirSync(resolve(ROOT, craft)))
    if (name.endsWith('.json') && name !== 'order.json')
      codes.push(json(`${craft}/${name}`).identifiers?.naif);
  return new Set(codes);
}

async function reportAbsent() {
  const response = await fetch(HORIZONS_LIST_URL);
  if (!response.ok) throw new Error(`Horizons : HTTP ${response.status}`);
  const { moons, craft } = absentFrom(
    horizonsRows(await response.text()),
    knownCodes()
  );
  if (asJson) return console.log(JSON.stringify({ moons, craft }, null, 2));
  for (const [planet, list] of Map.groupBy(moons, ({ planet }) => planet)) {
    const named = list.filter(({ name }) => name).map(({ name }) => name);
    console.log(
      `${planet} : ${named.length} lune(s) nommée(s) absente(s), ${list.length - named.length} sans nom`
    );
    if (named.length > 0) console.log(`  ${named.join(', ')}`);
  }
  console.log(
    `engins : ${craft.length} codes absents (étages et capsules compris, et les satellites de la Terre que Galaxy montre déjà)`
  );
  console.log(`  ${craft.map(({ name }) => name).join(', ')}`);
}

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': resolve(ROOT, 'src') } },
});

try {
  const { collectInventory } = await loader.ssrLoadModule(
    '/src/inventory/collect.ts'
  );
  const { renderInventory } = await loader.ssrLoadModule(
    '/src/inventory/render.ts'
  );
  const inventory = collectInventory(ROOT);
  console.log(
    asJson ? JSON.stringify(inventory, null, 2) : renderInventory(inventory)
  );
} finally {
  await loader.close();
}

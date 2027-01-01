#!/usr/bin/env node
/* global Buffer, console, fetch, process */
/**
 * LES PAQUETS DE PUBLICATION DES RÉGIONS (GAL-REGIONAL-EXPLORATION-001, puis lot 6), ADDITIFS : un par lot de tuiles.
 *
 * Rien n'est publié ici. Ce script DÉRIVE, depuis les inventaires du cuiseur
 * (`scripts/pending-publication/<id>/objects.json`), les manifestes (`public/assets/imagery/<id>/`)
 * et les fiches, le contrat de publication des régions d'un paquet (champ `publication` de la recette, `regional-exploration-001` sans lui) :
 *   scripts/pending-publication/<paquet>/bundle.json
 * et, avec `--origin <url>` (le propriétaire, APRÈS le téléversement), vérifie chaque objet sur
 * l'origine : 200, `image/jpeg`, taille, SHA-256, CORS, cache immuable ; chemin fantôme en 404.
 *
 *   node scripts/regional-publication-bundle.mjs                 écrit bundle.json
 *   node scripts/regional-publication-bundle.mjs --check          échoue si le fichier a dérivé
 *   node scripts/regional-publication-bundle.mjs --local          relit les octets de .cache/ (SHA-256)
 *   node scripts/regional-publication-bundle.mjs --origin <url>   vérifie l'origine (GET de chaque objet)
 *   node scripts/regional-publication-bundle.mjs --tar <fichier>  archive RELATIVE à téléverser
 *
 * `--bundle <paquet>` choisit le paquet ; sans lui, `--check` et l'écriture les traitent tous, `--local`, `--origin` et `--tar` le premier.
 *
 * Régions incluses : toute cible de la recette qui a `region: true`, une fiche livrée et un hachage
 * dans sa fiche, SAUF celles déjà publiées (`ALREADY_PUBLISHED`, Apollo 11).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BUNDLES = [
  'regional-exploration-001',
  'landing-sites-002',
  'lunar-south-sites-003',
  'lunar-impacts-004',
  'europa-galileo-005',
  'closer-ground-021',
  'apollo-sites-044',
  'landers-048',
  'new-craters-062',
  'new-craters-064',
];
const outOf = (id) =>
  join(ROOT, `scripts/pending-publication/${id}/bundle.json`);
/** Déjà hébergée et vérifiée par un lot antérieur : jamais republiée par celui-ci. */
export const ALREADY_PUBLISHED = new Set(['moon-lroc-nac-apollo11-5m']);

const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));

export function buildBundle(bundleId = BUNDLES[0]) {
  const recipe = read('scripts/imagery-tile-targets.json');
  const regions = [];
  for (const [id, target] of Object.entries(recipe.targets)) {
    if (!target.region || ALREADY_PUBLISHED.has(id)) continue;
    if ((target.publication ?? BUNDLES[0]) !== bundleId) continue;
    const fiche = read(`src/registry/products/tilesets/${id}.json`);
    const manifest = read(`public/assets/imagery/${id}/manifest.json`);
    const inventory = read(`scripts/pending-publication/${id}/objects.json`);
    const hash = /\/imagery\/[^/]+\/([0-9a-f]{12})\//.exec(
      fiche.service.template
    )?.[1];
    if (!hash || hash !== manifest.hash || hash !== inventory.hash)
      throw new Error(
        `${id} : hachages discordants (fiche ${hash}, manifeste ${manifest.hash}, inventaire ${inventory.hash})`
      );
    if (inventory.count !== inventory.objects.length)
      throw new Error(`${id} : compte de l'inventaire faux`);
    const bytes = inventory.objects.reduce((n, o) => n + o.bytes, 0);
    if (bytes !== inventory.totalBytes || bytes !== manifest.totalBytes)
      throw new Error(`${id} : octets discordants`);
    const perLevel = {};
    for (const o of inventory.objects) {
      const level = /\/(\d+)\/\d+\/\d+\.jpg$/.exec(o.path)[1];
      perLevel[level] = (perLevel[level] ?? 0) + 1;
    }
    regions.push({
      id,
      body: fiche.body,
      hash,
      destination: `assets/imagery/${id}/${hash}/`,
      origin: `https://galaxy-data.adrianguichard.dev/assets/imagery/${id}/${hash}/`,
      mime: 'image/jpeg',
      count: inventory.count,
      totalBytes: bytes,
      tilesPerLevel: perLevel,
      license: fiche.license,
      rights: fiche.rights,
      credit: fiche.providers
        .filter((p) => !p.roles.includes('host'))
        .map((p) => p.name),
      inventory: `scripts/pending-publication/${id}/objects.json`,
      inventorySha256: createHash('sha256')
        .update(
          readFileSync(
            join(ROOT, `scripts/pending-publication/${id}/objects.json`)
          )
        )
        .digest('hex'),
    });
  }
  regions.sort((a, b) => a.id.localeCompare(b.id));
  return {
    id: bundleId,
    additive: true,
    note: 'Un seul jeu de répertoires hachés immuables, additif : aucun fichier publié n’est remplacé ni supprimé. Rien n’est publié par ce fichier.',
    totals: {
      regions: regions.length,
      objects: regions.reduce((n, r) => n + r.count, 0),
      bytes: regions.reduce((n, r) => n + r.totalBytes, 0),
    },
    regions,
  };
}

const serialise = (bundle) => `${JSON.stringify(bundle, null, 2)}\n`;

async function verifyLocal(bundle) {
  let checked = 0;
  for (const r of bundle.regions) {
    const inv = read(r.inventory);
    for (const o of inv.objects) {
      const file = join(ROOT, '.cache/galaxy-data', r.destination, o.path);
      if (!existsSync(file)) throw new Error(`${r.id} : ${file} absent`);
      const buf = readFileSync(file);
      if (buf.length !== o.bytes) throw new Error(`${file} : taille`);
      if (createHash('sha256').update(buf).digest('hex') !== o.sha256)
        throw new Error(`${file} : SHA-256`);
      checked += 1;
    }
  }
  console.log(`local : ${checked} objets relus, tailles et SHA-256 identiques`);
}

async function verifyOrigin(bundle, origin, pageOrigin) {
  const base = origin.replace(/\/$/, '');
  let ok = 0;
  const failures = [];
  const queue = [];
  for (const r of bundle.regions)
    for (const o of read(r.inventory).objects) queue.push([r, o]);
  const worker = async () => {
    for (;;) {
      const item = queue.pop();
      if (!item) return;
      const [r, o] = item;
      const url = `${base}/${r.destination}${o.path}`;
      try {
        const res = await fetch(url, { headers: { Origin: pageOrigin } });
        const buf = Buffer.from(await res.arrayBuffer());
        const problems = [];
        if (res.status !== 200) problems.push(`HTTP ${res.status}`);
        if (res.headers.get('content-type') !== 'image/jpeg')
          problems.push(`type ${res.headers.get('content-type')}`);
        if (buf.length !== o.bytes) problems.push(`taille ${buf.length}`);
        if (createHash('sha256').update(buf).digest('hex') !== o.sha256)
          problems.push('SHA-256');
        const cors = res.headers.get('access-control-allow-origin');
        if (cors !== '*' && cors !== pageOrigin) problems.push(`CORS ${cors}`);
        if (problems.length) failures.push(`${url} : ${problems.join(', ')}`);
        else ok += 1;
      } catch (error) {
        failures.push(`${url} : ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  // Témoin : le même chemin sous un hachage qui n'a jamais existé doit répondre 404.
  for (const r of bundle.regions) {
    const first = read(r.inventory).objects[0];
    const ghost = `${base}/${r.destination.replace(r.hash, '0'.repeat(12))}${first.path}`;
    const res = await fetch(ghost);
    if (res.status !== 404)
      failures.push(`${ghost} : témoin attendu 404, reçu ${res.status}`);
  }
  console.log(
    `origine : ${ok} objets conformes sur ${queue.length + ok + failures.length}`
  );
  if (failures.length) {
    console.error(failures.slice(0, 20).join('\n'));
    throw new Error(`${failures.length} défaut(s)`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  const chosen = option('--bundle');
  if (chosen && !BUNDLES.includes(chosen))
    throw new Error(`paquet inconnu : ${chosen} (${BUNDLES.join(', ')})`);
  const bundle = buildBundle(chosen ?? BUNDLES[0]);
  const all = () => (chosen ? [bundle] : BUNDLES.map((id) => buildBundle(id)));
  const size = ({ id, totals }) =>
    `${id} : ${totals.regions} régions, ${totals.objects} objets, ${totals.bytes} octets`;
  if (args.includes('--check')) {
    for (const each of all()) {
      const out = outOf(each.id);
      const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
      if (current !== serialise(each)) {
        console.error(`${each.id} : périmé, relancer sans option`);
        process.exit(1);
      }
      console.log(`à jour, ${size(each)}`);
    }
  } else if (args.includes('--local')) {
    await verifyLocal(bundle);
  } else if (option('--origin')) {
    await verifyOrigin(
      bundle,
      option('--origin'),
      option('--page-origin') ?? 'https://galaxy.adrianguichard.dev'
    );
  } else if (option('--tar')) {
    // Archive RELATIVE depuis `.cache/galaxy-data` (Git Bash lit `C:` comme un nom de machine).
    const list = bundle.regions.map((r) => r.destination.replace(/\/$/, ''));
    const run = spawnSync(
      'tar',
      ['cf', option('--tar'), '-C', '.cache/galaxy-data', ...list],
      { stdio: 'inherit', cwd: ROOT }
    );
    process.exit(run.status ?? 1);
  } else {
    for (const each of all()) {
      mkdirSync(dirname(outOf(each.id)), { recursive: true });
      writeFileSync(outOf(each.id), serialise(each));
      console.log(size(each));
    }
  }
}

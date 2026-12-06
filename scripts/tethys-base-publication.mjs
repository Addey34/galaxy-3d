/* global console, process, fetch, Buffer, URL */
/**
 * PUBLICATION BORNÉE DES QUATRE TEXTURES DE TÉTHYS (GAL-SURFACE-DEPTH-001) : ce script ne PUBLIE jamais.
 * Il lit le paquet `scripts/pending-publication/tethys-base-001/bundle.json` et prouve, avant toute publication :
 *   1. les quatre fichiers CANDIDATS (dossier `--candidates`, défaut `.cache/surface-depth-001-candidates/tethys`) ont
 *      la taille et le SHA-256 du paquet ;
 *   2. la SAUVEGARDE des versions actuelles (`--backup`, défaut `.cache/surface-depth-001-candidates/backup-current`) a
 *      les octets servis par l'origine (SHA-256 du paquet) ;
 *   3. l'origine sert aujourd'hui EXACTEMENT les versions « actuelles » (lecture complète, SHA-256) ;
 *   4. le paquet nomme quatre chemins sous `assets/textures/tethys/`, rien d'autre : aucun autre fichier, paramètre
 *      ni Worker n'est concerné (le surensemble déployé est l'arbre de travail avec ces quatre octets échangés ;
 *      `static-origin-publish.mjs` prouve que l'arbre est identique à l'origine pour les 280 autres).
 * Sortie : 0 conforme, 1 écart, 2 origine illisible. `--origin <url>` change l'hôte lu.
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const value = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const origin = value(
  '--origin',
  'https://galaxy-static.galaxy-3d.workers.dev'
).replace(/\/+$/, '');
const candDir = resolve(
  ROOT,
  value('--candidates', '.cache/surface-depth-001-candidates/tethys')
);
const backDir = resolve(
  ROOT,
  value('--backup', '.cache/surface-depth-001-candidates/backup-current')
);
const bundle = JSON.parse(
  readFileSync(
    join(ROOT, 'scripts/pending-publication/tethys-base-001/bundle.json'),
    'utf8'
  )
);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const problems = [];

for (const f of bundle.files) {
  if (!f.path.startsWith('assets/textures/tethys/tethys_surface_'))
    problems.push(`chemin hors périmètre : ${f.path}`);
  const name = f.path.split('/').pop();
  for (const [label, dir, want] of [
    ['candidat', candDir, f.candidate],
    ['sauvegarde', backDir, f.current],
  ]) {
    const file = join(dir, name);
    if (!existsSync(file)) {
      problems.push(`${label} absent : ${file}`);
      continue;
    }
    const bytes = readFileSync(file);
    if (bytes.length !== want.bytes || sha(bytes) !== want.sha256)
      problems.push(`${label} différent du paquet : ${name}`);
  }
}
if (bundle.files.length !== 4)
  problems.push('le paquet doit nommer exactement 4 fichiers');

let unreadable = false;
for (const f of bundle.files) {
  try {
    const res = await fetch(`${origin}/${f.path}`);
    if (res.status !== 200)
      problems.push(`origine : ${f.path} répond ${res.status}`);
    else {
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length !== f.current.bytes || sha(bytes) !== f.current.sha256)
        problems.push(
          `origine : ${f.path} n'est pas la version « actuelle » du paquet (déjà remplacée ?)`
        );
    }
  } catch {
    unreadable = true;
  }
}
if (unreadable) {
  console.error('Origine illisible.');
  process.exit(2);
}
const delta = bundle.files.reduce(
  (n, f) => n + f.candidate.bytes - f.current.bytes,
  0
);
console.log(
  `Paquet ${bundle.id} : ${bundle.files.length} fichiers, ${bundle.files.reduce((n, f) => n + f.candidate.bytes, 0)} octets candidats (${delta >= 0 ? '+' : ''}${delta} par rapport aux actuels).`
);
if (problems.length) {
  for (const p of problems) console.error(`ÉCART : ${p}`);
  process.exit(1);
}
console.log(
  'CONFORME : candidats, sauvegarde et origine actuelle concordent avec le paquet ; périmètre = 4 fichiers de Téthys.'
);

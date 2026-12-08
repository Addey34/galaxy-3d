#!/usr/bin/env node
/* global console, process, Buffer */
/**
 * LA PROVENANCE DU BUILD PUBLIÉ (GAL-RELEASE-RELIABILITY-001, axe D, corrigée après la revue CTO du 2026-12-08).
 *
 * Le job `verify` écrit `build-provenance.json` à côté du dossier à publier ; le job `publish` le relit APRÈS le
 * téléchargement de l'artefact et refuse de publier si quoi que ce soit a changé. La première version ne vérifiait
 * que le commit, le nom de l'entrée applicative et l'empreinte de `index.html` : un fichier modifié, retiré ou
 * ajouté ailleurs dans le dossier passait. L'empreinte couvre maintenant TOUT le dossier :
 *
 *   - chaque fichier régulier est haché (SHA-256 de son contenu, taille) ;
 *   - la liste est triée par chemin POSIX relatif (ordre des octets UTF-8), donc indépendante du système de fichiers ;
 *   - `treeSha256` est le SHA-256 des lignes `<hash>  <taille>  <chemin>` : un chemin, un contenu ou une taille
 *     différent, un fichier absent ou en trop change la racine ;
 *   - un lien symbolique ou un fichier spécial est REFUSÉ (ce qui est publié est ce qui est lu) ; un dossier vide
 *     n'est pas publié par Pages et n'entre pas dans l'empreinte.
 *
 * Linéaire : chaque octet est lu une fois, chaque fichier est trié une fois. La racine est aussi passée par un
 * canal indépendant de l'artefact (`outputs` du job `verify`, option `--expect-tree`), pour qu'un artefact altéré ne
 * puisse pas porter à la fois les octets et la preuve.
 *
 *   node scripts/verify-build-provenance.mjs write  --dir dist-pages --sha <sha> --out build-provenance.json [--github-output]
 *   node scripts/verify-build-provenance.mjs verify --dir dist-pages --sha <sha> --file build-provenance.json [--expect-tree <racine>]
 */
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  lstatSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Tous les fichiers de `dir`, chemins POSIX relatifs triés par octets UTF-8. Refuse tout ce qui n'est pas régulier. */
export function listFiles(dir) {
  const out = [];
  const walk = (abs, rel) => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (/[\r\n]/.test(relPath))
        throw new Error(`chemin avec saut de ligne refusé : ${relPath}`);
      const path = join(abs, entry.name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink())
        throw new Error(`lien symbolique refusé : ${relPath}`);
      if (stat.isDirectory()) walk(path, relPath);
      else if (stat.isFile()) out.push({ rel: relPath, path, size: stat.size });
      else throw new Error(`fichier spécial refusé : ${relPath}`);
    }
  };
  walk(dir, '');
  return out.sort((a, b) =>
    Buffer.compare(Buffer.from(a.rel), Buffer.from(b.rel))
  );
}

/** L'empreinte déterministe de tout le dossier : { treeSha256, fileCount, totalBytes, files: { chemin: sha256 } }. */
export function hashTree(dir) {
  const files = {};
  const lines = [];
  let totalBytes = 0;
  for (const f of listFiles(dir)) {
    const bytes = readFileSync(f.path);
    const hash = sha256(bytes);
    files[f.rel] = hash;
    lines.push(`${hash}  ${bytes.length}  ${f.rel}\n`);
    totalBytes += bytes.length;
  }
  return {
    treeSha256: sha256(lines.join('')),
    fileCount: lines.length,
    totalBytes,
    files,
  };
}

export function describeBuild(dir, sha) {
  const tree = hashTree(dir);
  const entry = Object.keys(tree.files).find(
    (f) =>
      f.startsWith('assets/SolarSystemApp-') &&
      f.endsWith('.js') &&
      !f.slice('assets/'.length).includes('/')
  );
  if (!entry) throw new Error(`${dir}/assets sans SolarSystemApp-*.js`);
  const indexHash = tree.files['index.html'];
  if (!indexHash) throw new Error(`${dir} sans index.html`);
  return {
    sha,
    entry: entry.slice('assets/'.length),
    indexSha256: indexHash,
    ...tree,
  };
}

/** Les raisons de refuser (liste vide : le dossier est octet pour octet celui qui a été qualifié). */
export function mismatches(recorded, actual, expectTree) {
  const out = [];
  for (const key of [
    'sha',
    'entry',
    'indexSha256',
    'treeSha256',
    'fileCount',
    'totalBytes',
  ])
    if (recorded?.[key] !== actual[key])
      out.push(
        `${key} : enregistré ${String(recorded?.[key]).slice(0, 16)}, trouvé ${String(actual[key]).slice(0, 16)}`
      );
  if (expectTree !== undefined && expectTree !== actual.treeSha256)
    out.push(
      `racine : attendue (canal indépendant) ${String(expectTree).slice(0, 16)}, trouvée ${actual.treeSha256.slice(0, 16)}`
    );
  if (recorded?.files && typeof recorded.files === 'object') {
    const was = recorded.files;
    const now = actual.files;
    const changed = Object.keys(was).filter(
      (f) => f in now && now[f] !== was[f]
    );
    const missing = Object.keys(was).filter((f) => !(f in now));
    const extra = Object.keys(now).filter((f) => !(f in was));
    const show = (label, list) =>
      list.length
        ? out.push(
            `${label} (${list.length}) : ${list.slice(0, 5).join(', ')}${list.length > 5 ? ', …' : ''}`
          )
        : undefined;
    show('fichiers modifiés', changed);
    show('fichiers absents', missing);
    show('fichiers en trop', extra);
  }
  return out;
}

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(
    process.argv[1].replaceAll('\\', '/').split('/').pop()
  )
) {
  const mode = process.argv[2];
  try {
    const started = Date.now();
    const actual = describeBuild(arg('dir'), arg('sha'));
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const size = `${actual.fileCount} fichiers, ${(actual.totalBytes / 1048576).toFixed(0)} Mio, empreinte calculée en ${seconds} s`;
    if (mode === 'write') {
      writeFileSync(arg('out'), JSON.stringify(actual) + '\n');
      if (
        process.argv.includes('--github-output') &&
        process.env['GITHUB_OUTPUT']
      )
        appendFileSync(
          process.env['GITHUB_OUTPUT'],
          `tree=${actual.treeSha256}\n`
        );
      console.log(
        `provenance écrite : ${actual.entry}, racine ${actual.treeSha256}, ${size}`
      );
    } else if (mode === 'verify') {
      const bad = mismatches(
        JSON.parse(readFileSync(arg('file'), 'utf8')),
        actual,
        arg('expect-tree')
      );
      if (bad.length) {
        console.error(`PROVENANCE REFUSÉE :\n- ${bad.join('\n- ')}`);
        process.exit(1);
      }
      console.log(
        `provenance conforme : ${actual.entry}, racine ${actual.treeSha256}, ${size}`
      );
    } else throw new Error('mode : write | verify');
  } catch (error) {
    console.error(`provenance impossible : ${error.message}`);
    process.exit(2);
  }
}

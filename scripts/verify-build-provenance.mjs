#!/usr/bin/env node
/* global console, process */
/**
 * LA PROVENANCE DU BUILD PUBLIÉ (GAL-RELEASE-RELIABILITY-001, axe D). Le job `verify` écrit
 * `build-provenance.json` à côté du dossier à publier (commit, empreinte SHA-256 de `index.html` et nom de
 * l'entrée applicative) ; le job `publish` le relit APRÈS le téléchargement de l'artefact et refuse de publier si
 * le commit n'est pas celui du workflow ou si les octets ne sont plus ceux qui ont été qualifiés.
 *
 *   node scripts/verify-build-provenance.mjs write  --dir dist-pages --sha <sha> --out build-provenance.json
 *   node scripts/verify-build-provenance.mjs verify --dir dist-pages --sha <sha> --file build-provenance.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function describeBuild(dir, sha) {
  const index = readFileSync(join(dir, 'index.html'));
  const entry = readdirSync(join(dir, 'assets')).find(
    (f) => f.startsWith('SolarSystemApp-') && f.endsWith('.js')
  );
  if (!entry) throw new Error(`${dir}/assets sans SolarSystemApp-*.js`);
  return {
    sha,
    entry,
    indexSha256: createHash('sha256').update(index).digest('hex'),
  };
}

/** Les raisons de refuser (liste vide : le build est bien celui qui a été qualifié). */
export function mismatches(recorded, actual) {
  const out = [];
  for (const key of ['sha', 'entry', 'indexSha256'])
    if (recorded?.[key] !== actual[key])
      out.push(
        `${key} : enregistré ${String(recorded?.[key]).slice(0, 16)}, trouvé ${String(actual[key]).slice(0, 16)}`
      );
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
    const actual = describeBuild(arg('dir'), arg('sha'));
    if (mode === 'write') {
      writeFileSync(arg('out'), JSON.stringify(actual, null, 2) + '\n');
      console.log(
        `provenance écrite : ${actual.entry} ${actual.indexSha256.slice(0, 12)}`
      );
    } else if (mode === 'verify') {
      const bad = mismatches(
        JSON.parse(readFileSync(arg('file'), 'utf8')),
        actual
      );
      if (bad.length) {
        console.error(`PROVENANCE REFUSÉE :\n- ${bad.join('\n- ')}`);
        process.exit(1);
      }
      console.log(`provenance conforme : ${actual.entry}`);
    } else throw new Error('mode : write | verify');
  } catch (error) {
    console.error(`provenance impossible : ${error.message}`);
    process.exit(2);
  }
}

/* global console, process */
/**
 * Enveloppe d'acquisition d'une cible dans des index PDS déjà téléchargés (GAL-SURFACE-COVERAGE-002).
 *
 *   node scripts/derive-acquisition-envelope.mjs --target GANYMEDE \
 *        --voyager .cache/surface-cov2/vg --galileo .cache/surface-cov2/go
 *
 * Chaque dossier contient les `imgindex.tab` des volumes (un fichier `*.tab` par volume). Le script
 * LIT, il ne télécharge pas : les index viennent de pds-imaging.jpl.nasa.gov
 * (`/data/vg1_vg2-j-iss-2-edr-v3.0/vg_00NN/index/imgindex.tab`,
 * `/data/go-j_jsa-ssi-2-redr-v1.0/go_00NN/index/imgindex.tab`). Un volume manquant fausserait
 * l'enveloppe en silence : `--expect-voyager N` et `--expect-galileo N` échouent si le nombre de
 * fichiers lus diffère (compter ce qui MANQUE).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { envelopeOf, INDEX_FORMATS } from './acquisition-envelope.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const target = opt('target');
if (!target) {
  console.error('--target requis (ex. GANYMEDE)');
  process.exit(2);
}

function readDir(dir, expected) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.tab'))
    .sort();
  if (expected !== undefined && files.length !== Number(expected)) {
    console.error(`${dir} : ${files.length} volumes lus, ${expected} attendus`);
    process.exit(1);
  }
  return {
    files,
    lines: files.flatMap((f) =>
      readFileSync(join(dir, f), 'latin1').split(/\r?\n/)
    ),
  };
}

const parts = [];
for (const [kind, format] of Object.entries(INDEX_FORMATS)) {
  const dir = opt(kind);
  if (!dir) continue;
  const { files, lines } = readDir(dir, opt(`expect-${kind}`));
  const env = envelopeOf(lines, format, target);
  parts.push({ kind, volumes: files.length, ...env });
}
if (parts.length === 0) {
  console.error('au moins un de --voyager / --galileo');
  process.exit(2);
}
const firsts = parts
  .map((p) => p.first)
  .filter(Boolean)
  .sort();
const lasts = parts
  .map((p) => p.last)
  .filter(Boolean)
  .sort();
console.log(
  JSON.stringify(
    { target, envelope: [firsts[0] ?? null, lasts.at(-1) ?? null], parts },
    null,
    2
  )
);

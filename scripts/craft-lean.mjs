/* global console, process */
/**
 * LES VARIANTES « LÉGÈRES » DES MODÈLES D'ENGINS (GAL-SPACECRAFT-ASSET-EXCELLENCE-002).
 *
 * Vingt-deux fichiers de la NASA (onze ajoutés le 2026-12-31) portent des textures dont le poids est dominé par des PNG de repli (Cassini, Hubble, Aqua, Parker,
 * Rosetta, Dawn, MESSENGER, NEAR, Stardust : 77 à 86 % du fichier, jamais décodés par un navigateur qui lit le WebP) ou par des PNG sans équivalent WebP
 * (New Horizons, ExoMars). `<id>-lean.glb` est dérivé de l'ORIGINAL, qui reste en place, inchangé, servi aux navigateurs qui ne
 * décodent pas le WebP (`core/webpSupport`) :
 *   - les PNG de repli des textures `EXT_texture_webp` sont retirés (octets WebP d'origine conservés tels quels, avec perte
 *     comme la NASA les a faits) ;
 *   - chaque PNG sans jumeau WebP est retranscodé en WebP SANS PERTE, retenu seulement si le décodage rend des pixels
 *     RGBA bruts IDENTIQUES et que le gain dépasse 5 % ;
 *   - les images d'octets identiques sont fusionnées (ExoMars en portait cinq en double) ;
 *   - `EXT_texture_webp` devient REQUISE : un chargeur qui ne la lit pas échoue au lieu d'afficher un modèle sans texture.
 * Aucune géométrie, aucun noeud, aucun matériau ne change. Aucune variante à demi-résolution : elle perdait du détail aux vues
 * rapprochées (`docs/ARCHITECTURE.md` § « Les modèles d'engins : fidélité, présentation et allègement des textures »).
 *
 *   node scripts/craft-lean.mjs          écrit les fichiers dérivés et le bloc `lean` du registre
 *   node scripts/craft-lean.mjs --publish  APRÈS la publication sur le Worker : range les fichiers dans `public/`, lève `published`
 *                                        au registre, retire le dossier d'attente
 *   node scripts/craft-lean.mjs --check  refuse toute dérive : empreintes du registre ET invariants (pixels des textures
 *                                        décodées identiques, géométrie octet pour octet, noeuds et matériaux inchangés)
 *
 * Ordre d'exécution : `import-craft-models.mjs`, puis `craft-standalone.mjs`, puis ce script. Les octets d'un WebP sans perte
 * dépendent de la version de `sharp` : `--check` ne les rejoue pas, il vérifie ce que le registre scelle (empreinte du fichier
 * en place) et ce qui compte (les pixels).
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readGlb } from './glb-dependencies.mjs';
import { rewrite, VARIANTS } from './derive-craft-variants.mjs';

// `CRAFT_LEAN_ROOT` : un autre arbre de travail (le test de `--publish` joue sur une copie, jamais sur le dépôt).
const root =
  process.env.CRAFT_LEAN_ROOT ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'public/assets/models/craft');
const MANIFEST = path.join(root, 'src/registry/craft/files.json');
/** Tant qu'une variante n'est pas publiée, elle attend ici, hors de `public/` (donc hors de la build). */
export const PENDING_DIR = path.join(
  root,
  'scripts/pending-publication/craft-lean-002'
);
/** Où se trouve la variante : `public/` une fois publiée et déplacée, sinon le dossier d'attente. */
export function leanLocation(file) {
  const published = path.join(DIR, `${file}.glb`);
  return fs.existsSync(published)
    ? published
    : path.join(PENDING_DIR, `${file}.glb`);
}
const WEBP = 'EXT_texture_webp';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Les modèles dont la variante légère est retenue : ceux dont la mesure l'a démontrée sans perte (rapport privé du lot 001). */
export const LEAN_IDS = [
  'exomars-tgo',
  'new-horizons',
  'aqua-b',
  'cassini-huygens-a',
  'hubble-a',
  'rosetta',
  'parker-solar-probe',
  'dawn',
  'messenger',
  'near-shoemaker',
  'stardust',
  'pioneer-10',
  'ulysses',
  'deep-impact',
  'deep-space-1',
  'clementine',
  'mro',
  'mars-odyssey',
  'chandra',
  'kepler',
  'themis',
  'marco',
];

export const TRANSFORMATION =
  'Images dédoublonnées ; PNG de repli des textures WebP retirés (octets WebP de la NASA conservés) ; PNG sans équivalent WebP retranscodés en WebP sans perte, pixels RGBA identiques vérifiés image par image ; EXT_texture_webp requise ; aucun octet de géométrie, aucun noeud, aucun matériau modifié.';

const slice = (json, bin, view) => {
  const v = json.bufferViews[view];
  const o = v.byteOffset ?? 0;
  return bin.subarray(o, o + v.byteLength);
};
const rgba = (bytes) => sharp(bytes).ensureAlpha().raw().toBuffer();

/** Octets de la géométrie, dans l'ordre des maillages (Draco ou accesseurs bruts). */
function geometryDigest(json, bin) {
  const h = createHash('sha256');
  const feed = (view) => h.update(slice(json, bin, view));
  for (const m of json.meshes ?? [])
    for (const p of m.primitives) {
      for (const e of Object.values(p.extensions ?? {}))
        if (e.bufferView !== undefined) feed(e.bufferView);
      for (const a of [...Object.values(p.attributes), p.indices])
        if (a !== undefined && json.accessors[a].bufferView !== undefined)
          feed(json.accessors[a].bufferView);
    }
  return h.digest('hex');
}

/** Image réellement utilisée par une texture dans three : le WebP quand l'extension existe, sinon la source. */
const usedSource = (tex) => tex.extensions?.[WEBP]?.source ?? tex.source;

/**
 * Les invariants d'une variante : rend la liste des écarts (vide = conforme).
 * Pixels identiques pour CHAQUE texture ; géométrie, noeuds, scènes, matériaux, maillages (hors renvois de tampon) inchangés.
 */
export async function leanProblems(originalBytes, leanBytes) {
  const a = readGlb(originalBytes);
  const b = readGlb(leanBytes);
  const problems = [];
  if (!b.json.extensionsRequired?.includes(WEBP))
    problems.push('EXT_texture_webp non requise');
  if (geometryDigest(a.json, a.bin) !== geometryDigest(b.json, b.bin))
    problems.push('géométrie différente');
  for (const key of ['nodes', 'scenes', 'materials', 'scene', 'asset'])
    if (JSON.stringify(a.json[key]) !== JSON.stringify(b.json[key]))
      problems.push(`${key} différent`);
  if ((a.json.textures ?? []).length !== (b.json.textures ?? []).length) {
    problems.push('nombre de textures différent');
    return problems;
  }
  for (const [i, tex] of (a.json.textures ?? []).entries()) {
    const other = b.json.textures[i];
    if (other.source !== undefined)
      problems.push(`texture ${i} : repli PNG gardé (variante non allégée)`);
    const x = slice(a.json, a.bin, a.json.images[usedSource(tex)].bufferView);
    const y = slice(b.json, b.bin, b.json.images[usedSource(other)].bufferView);
    if (!x.equals(y)) {
      const [mx, my] = await Promise.all([
        sharp(x).metadata(),
        sharp(y).metadata(),
      ]);
      if (mx.width !== my.width || mx.height !== my.height)
        problems.push(`texture ${i} : dimensions différentes`);
      else if (!(await rgba(x)).equals(await rgba(y)))
        problems.push(`texture ${i} : pixels décodés différents`);
    }
  }
  return problems;
}

if (process.argv[1]?.endsWith('craft-lean.mjs')) {
  const check = process.argv.includes('--check');
  const publish = process.argv.includes('--publish');
  const registry = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  let bad = 0;
  let derived = 0;
  if (publish) {
    // À lancer APRÈS la publication sur le Worker (`static-origin-publish.mjs --verify` conforme) : range les fichiers dans
    // `public/` (donc dans la build, que l'origine sert déjà), lève `published` au registre, retire le dossier d'attente.
    // Deux temps : tout est vérifié AVANT de rien déplacer, un refus ne laisse rien à moitié rangé.
    const moves = [];
    for (const id of LEAN_IDS) {
      const lean = registry.files[id]?.lean;
      if (!lean) {
        console.error(`${id} : pas de variante au registre`);
        bad++;
        continue;
      }
      const from = path.join(PENDING_DIR, `${lean.file}.glb`);
      const to = path.join(DIR, `${lean.file}.glb`);
      const source = fs.existsSync(from) ? from : to;
      if (
        !fs.existsSync(source) ||
        sha256(fs.readFileSync(source)) !== lean.sha256
      ) {
        console.error(`${lean.file} : absent ou différent du registre`);
        bad++;
        continue;
      }
      moves.push({ lean, from, to, source });
    }
    if (bad) process.exit(1);
    for (const { lean, from, to, source } of moves) {
      if (source === from) fs.renameSync(from, to);
      lean.published = true;
    }
    if (bad) process.exit(1);
    fs.writeFileSync(MANIFEST, JSON.stringify(registry, null, 2) + '\n');
    fs.rmSync(PENDING_DIR, { recursive: true, force: true });
    console.log('Variantes légères publiées : rangées dans public/.');
    process.exit(0);
  }
  for (const id of LEAN_IDS) {
    const entry = registry.files[id];
    if (!entry) {
      console.error(`${id} : absent du registre`);
      bad++;
      continue;
    }
    const original = fs.readFileSync(path.join(DIR, `${id}.glb`));
    if (sha256(original) !== entry.sha256) {
      console.error(`${id} : l'original n'a pas l'empreinte du registre`);
      bad++;
      continue;
    }
    const file = `${id}-lean`;
    if (check) {
      const served = leanLocation(file);
      if (!fs.existsSync(served) || !entry.lean) {
        console.error(`DÉRIVE : ${file} absent`);
        bad++;
        continue;
      }
      const bytes = fs.readFileSync(served);
      // Cohérence de l'emplacement et du scellé : publiée = dans `public/` seulement ; sinon = dans le dossier d'attente seulement.
      const inPublic = fs.existsSync(path.join(DIR, `${file}.glb`));
      const inPending = fs.existsSync(path.join(PENDING_DIR, `${file}.glb`));
      if (
        entry.lean.published ? !inPublic || inPending : inPublic || !inPending
      ) {
        console.error(
          `DÉRIVE : ${file} publié=${entry.lean.published} public=${inPublic} attente=${inPending}`
        );
        bad++;
        continue;
      }
      const problems = await leanProblems(original, bytes);
      if (
        sha256(bytes) !== entry.lean.sha256 ||
        bytes.length !== entry.lean.bytes ||
        entry.lean.derivedFrom?.sha256 !== entry.sha256 ||
        entry.lean.transformation !== TRANSFORMATION ||
        problems.length
      ) {
        console.error(`DÉRIVE : ${file} ${problems.join(' ; ')}`);
        bad++;
      }
      continue;
    }
    // Une variante PUBLIÉE est scellée : la redériver avec une autre version de `sharp` changerait des octets déjà en ligne.
    if (
      entry.lean?.published &&
      entry.lean.derivedFrom.sha256 === entry.sha256 &&
      fs.existsSync(leanLocation(file)) &&
      sha256(fs.readFileSync(leanLocation(file))) === entry.lean.sha256
    )
      continue;
    const bytes = await rewrite(original, VARIANTS['webp-lossless']);
    const problems = await leanProblems(original, bytes);
    if (problems.length) {
      console.error(`${file} : refusé, ${problems.join(' ; ')}`);
      bad++;
      continue;
    }
    fs.mkdirSync(PENDING_DIR, { recursive: true });
    fs.writeFileSync(leanLocation(file), bytes);
    entry.lean = {
      file,
      bytes: bytes.length,
      sha256: sha256(bytes),
      triangles: entry.triangles,
      requires: WEBP,
      published: entry.lean?.published ?? false,
      derivedFrom: { sha256: entry.sha256, bytes: entry.bytes },
      transformation: TRANSFORMATION,
    };
    derived++;
    console.log(
      `${file}: ${bytes.length} o (original ${original.length} o, ${((100 * bytes.length) / original.length).toFixed(0)} %)`
    );
  }
  if (bad) process.exit(1);
  if (check) console.log('Variantes légères à jour.');
  else {
    fs.writeFileSync(MANIFEST, JSON.stringify(registry, null, 2) + '\n');
    console.log(`${derived} variante(s) légère(s).`);
  }
}

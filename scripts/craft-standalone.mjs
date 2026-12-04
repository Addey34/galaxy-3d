/* global console, process */
/**
 * RÉPARE LES MODÈLES D'ENGINS QUI RÉCLAMENT UN FICHIER QU'ILS NE PORTENT PAS (GAL-ENGINE-ADAPTIVE-001, AC3).
 *
 * Constat de production (2026-12-04) : `Terra.glb` de la NASA référence `..\Terra.fbm\Side_Panels_TERRA.tga` et
 * `..\Terra.fbm\solarpanels.tga`. Aucune de ces deux textures n'est publiée (ni le dépôt `nasa/NASA-3D-Resources`,
 * ni `science.nasa.gov`, ni le FBX qui ne porte que leurs chemins : lus tous les trois le 2026-12-04), et
 * `Terra.glb` de `science.nasa.gov` est octet pour octet celui du dépôt. On n'INVENTE donc pas de texture.
 *
 * Ce que le script fait : pour chaque fichier du registre `src/registry/craft/files.json` qui n'est pas autonome
 * (cf. `glb-dependencies.mjs`), il écrit `<id>-standalone.glb` à côté de l'ORIGINAL, qui reste en place et inchangé,
 * et déclare au registre un bloc `standalone` (fichier, taille, empreinte, images retirées). Le fichier dérivé ne
 * diffère de l'original que par le bloc JSON : les références introuvables sont retirées, les matériaux gardent
 * leurs facteurs de couleur. Les deux empreintes sont distinctes et toutes deux au registre.
 *
 *   node scripts/craft-standalone.mjs          écrit les fichiers dérivés et le registre
 *   node scripts/craft-standalone.mjs --check  refuse toute dérive (le dérivé se reproduit octet pour octet)
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dropExternalTextures, glbDependencies } from './glb-dependencies.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'public/assets/models/craft');
const MANIFEST = path.join(root, 'src/registry/craft/files.json');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const check = process.argv.includes('--check');
const registry = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
let bad = 0;
let derived = 0;

for (const [id, entry] of Object.entries(registry.files)) {
  const original = fs.readFileSync(path.join(DIR, `${id}.glb`));
  if (sha256(original) !== entry.sha256) {
    console.error(`${id} : l'original n'a pas l'empreinte du registre`);
    bad++;
    continue;
  }
  const deps = glbDependencies(original);
  if (deps.selfContained) {
    if (entry.standalone) {
      console.error(
        `${id} : déjà autonome, un bloc standalone n'a plus lieu d'être`
      );
      bad++;
    }
    continue;
  }
  const { bytes, removed } = dropExternalTextures(original);
  const file = `${id}-standalone`;
  const block = {
    file,
    bytes: bytes.length,
    sha256: sha256(bytes),
    triangles: entry.triangles,
    removedImages: removed.images,
    transformation:
      'Références de textures externes introuvables retirées du bloc JSON (images, textures, renvois des matériaux) ; aucun octet de géométrie modifié, aucune texture ajoutée.',
  };
  if (check) {
    const served = path.join(DIR, `${file}.glb`);
    if (
      !fs.existsSync(served) ||
      sha256(fs.readFileSync(served)) !== block.sha256 ||
      JSON.stringify(entry.standalone) !== JSON.stringify(block)
    ) {
      console.error(`DÉRIVE : ${file}`);
      bad++;
    }
  } else {
    fs.writeFileSync(path.join(DIR, `${file}.glb`), bytes);
    entry.standalone = block;
    derived++;
    console.log(
      `${file}: ${bytes.length} o (original ${original.length} o), ${removed.images.length} image(s) retirée(s)`
    );
  }
}

if (check) {
  if (bad) process.exit(1);
  console.log('Fichiers autonomes à jour.');
} else {
  if (bad) process.exit(1);
  fs.writeFileSync(MANIFEST, JSON.stringify(registry, null, 2) + '\n');
  console.log(`${derived} fichier(s) dérivé(s).`);
}

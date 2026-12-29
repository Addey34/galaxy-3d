#!/usr/bin/env node
/* global console, process */
/**
 * LA GRAVITÉ DES PLANÈTES, PUBLIÉE AU MANIFESTE DES ÉPHÉMÉRIDES (ligne 45.10, pas 2, 2026-10-11 ; les lunes le 2026-12-28).
 *
 * Entre deux échantillons, une sonde en orbite et une lune proche se propagent sous la gravité de leur planète
 * (`core/oblatePropagation.ts`). La conique seule ment : Juno à 4 000 km des nuages de Jupiter s'en écarte de plusieurs milliers
 * de km en quelques heures, et Encelade prenait 750 km de retard en deux jours. Chaque PLANÈTE publie donc `oblateness` :
 *
 *   - `gmKm3S2`, `j2`, `j4`, `radiusKm` : le modèle de gravité de l'éphéméride de ses lunes (`satelliteEphemerides` du relevé),
 *     celui qui a produit les états de nos fichiers ;
 *   - à défaut (Mercure, Vénus, la Terre) : le J2 et le rayon équatorial de sa fiche du NSSDCA ;
 *   - `poleRaDeg`, `poleDecDeg` : les termes constants du pôle IAU du noyau PCK de NAIF.
 *
 * Chaque LUNE de ces planètes publie `orbitGmKm3S2`, la masse autour de laquelle elle tourne : sa planète, les lunes du catalogue
 * plus proches qu'elle, et elle-même. La masse en kilogrammes de la fiche ne suffit pas : son arrondi et celui de la constante G
 * valent 174 km sur Encelade en deux jours.
 *
 * Tout est LU dans `src/config/factSources.snapshot.json` (`pnpm facts:snapshot`), rien n'est
 * saisi. Le manifeste et non le catalogue, parce que le catalogue voyage dans le JavaScript du
 * démarrage et que seul le service des éphémérides s'en sert. `--check` ne touche à rien et
 * sort en code 1 si une valeur publiée a dérivé du relevé. Garde : `src/config/moonGravity.test.ts`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { refreshStartupManifest } from './lib/startup-manifest.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = join(ROOT, 'public/assets/ephemerides/manifest.json');
const SNAPSHOT_PATH = join(ROOT, 'src/config/factSources.snapshot.json');
const checkOnly = process.argv.includes('--check');

const original = await readFile(MANIFEST_PATH, 'utf8');
const manifest = JSON.parse(original);
const snapshot = JSON.parse(await readFile(SNAPSHOT_PATH, 'utf8'));

/** La gravité que le relevé donne pour cette planète, ou `undefined`. */
export function oblatenessOf(name, snap) {
  const model = snap.satelliteEphemerides.bodies[name];
  const sheet = snap.nssdca.bodies[name];
  if (model ? model.j2 === 0 : sheet?.j2e6 === undefined) return undefined;
  const rotation = snap.naifRotation.bodies[name]?.rotation;
  if (!rotation)
    throw new Error(`${name} : un J2 publié mais aucun pôle au relevé`);
  return {
    ...(model
      ? {
          gmKm3S2: model.gmKm3S2,
          j2: model.j2,
          j4: model.j4,
          radiusKm: model.radiusKm,
        }
      : {
          j2: Number((sheet.j2e6 * 1e-6).toPrecision(12)),
          radiusKm: sheet.equatorialRadiusKm,
        }),
    poleRaDeg: rotation.poleRaDeg[0],
    poleDecDeg: rotation.poleDecDeg[0],
  };
}

/** La masse autour de laquelle cette lune tourne : sa planète, les lunes intérieures, elle-même ; ou `undefined`. */
export function orbitGmOf(name, planet, snap) {
  const model = snap.satelliteEphemerides.bodies[planet];
  const orbits = snap.jplSatellites.meanElements.bodies;
  const idOf = (moon) => snap.naifRotation.bodies[moon]?.naifId;
  // Une lune trop légère pour que l'éphéméride la pèse (les irrégulières) tourne autour des mêmes masses, sans la sienne.
  if (!model || !orbits[name]) return undefined;
  const inside = Object.keys(orbits).filter(
    (moon) =>
      idOf(moon) in model.moonGmKm3S2 &&
      orbits[moon].semiMajorAxisKm <= orbits[name].semiMajorAxisKm
  );
  return Number(
    inside
      .reduce((sum, moon) => sum + model.moonGmKm3S2[idOf(moon)], model.gmKm3S2)
      .toPrecision(12)
  );
}

const changed = [];
for (const [name, entry] of Object.entries(manifest.bodies)) {
  const before = JSON.stringify([entry.oblateness, entry.orbitGmKm3S2]);
  // Seuls les fichiers d'un corps lui-même : un segment n'est ni une planète ni une lune.
  const published = entry.segmentOf ? undefined : oblatenessOf(name, snapshot);
  if (published) entry.oblateness = published;
  else delete entry.oblateness;
  const orbitGm = entry.segmentOf
    ? undefined
    : orbitGmOf(name, entry.center, snapshot);
  if (orbitGm) entry.orbitGmKm3S2 = orbitGm;
  else delete entry.orbitGmKm3S2;
  const after = JSON.stringify([entry.oblateness, entry.orbitGmKm3S2]);
  if (after !== before) changed.push(`${name} : ${before} -> ${after}`);
}

const updated = `${JSON.stringify(manifest, null, 2)}\n`;
if (checkOnly) {
  if (updated !== original) {
    console.error('Le manifeste ne porte pas la gravité que le relevé donne :');
    for (const line of changed) console.error(`  ${line}`);
    console.error('Lance : pnpm ephemeris:oblateness');
    process.exitCode = 1;
  } else console.log('Manifeste à jour.');
} else if (updated === original)
  console.log('Manifeste déjà à jour, rien à écrire.');
else {
  await writeFile(MANIFEST_PATH, updated);
  refreshStartupManifest();
  console.log(`Manifeste réécrit, ${changed.length} entrée(s) :`);
  for (const line of changed) console.log(`  ${line}`);
}

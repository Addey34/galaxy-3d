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
 * Les petites lunes intérieures d'Uranus font exception (2026-12-29) : le JPL les place sur des ellipses qui précessent, dont la
 * distance ne répond pas exactement à la masse publiée d'Uranus. Sous celle-ci, elles manquaient l'échantillon suivant de 260 à
 * 2 540 km. La masse se MESURE alors sur leur fichier (`massOfFile`), et la lune porte `orbitGmFrom: "file"` : il reste 2 à 40 km.
 *
 * Tout le reste est LU dans `src/config/factSources.snapshot.json` (`pnpm facts:snapshot`), rien n'est
 * saisi. Le manifeste et non le catalogue, parce que le catalogue voyage dans le JavaScript du
 * démarrage et que seul le service des éphémérides s'en sert. `--check` ne touche à rien et
 * sort en code 1 si une valeur publiée a dérivé du relevé. Garde : `src/config/moonGravity.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  MOON_STEP_FRACTION,
  propagateOblate,
} from '../src/core/oblatePropagation.ts';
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

/** Au millième près, deux lunes partagent une orbite : Hélène tourne avec Dioné, dont la masse compte donc aussi. */
const SAME_ORBIT = 1.001;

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
      orbits[moon].semiMajorAxisKm <= orbits[name].semiMajorAxisKm * SAME_ORBIT
  );
  return Number(
    inside
      .reduce((sum, moon) => sum + model.moonGmKm3S2[idOf(moon)], model.gmKm3S2)
      .toPrecision(12)
  );
}

const KM_PER_AU = 149_597_870.7;
const OBLIQUITY = (84381.448 / 3600) * (Math.PI / 180);
/**
 * Écart relatif à partir duquel un fichier contredit la masse publiée. Mesuré le 2026-12-29 sur les 57 lunes proches : au plus
 * 1,1e-5 pour celles que le JPL intègre, au moins 5,1e-5 pour les treize d'Uranus. Le seuil est entre les deux groupes.
 */
const MASS_TOLERANCE = 3e-5;
/** Un fichier assez serré pour résoudre l'orbite s'interpole, il ne se propage pas. */
const MIN_REVOLUTIONS_PER_STEP = 0.3;

/** La masse sous laquelle chaque échantillon retombe sur le suivant, ou celle qu'on lui donne si elle y suffit déjà. */
function massOfFile(entry, gmKm3S2, planet) {
  if (!planet?.j4) return gmKm3S2;
  const { buffer } = new Uint8Array(
    readFileSync(join(dirname(MANIFEST_PATH), entry.file))
  );
  const samples = new Float64Array(buffer);
  const at = (index, offset) =>
    new THREE.Vector3().fromArray(samples, 6 * index + offset);
  const perAu = (gm) => (gm * 86_400 ** 2) / KM_PER_AU ** 3;
  const r = at(0, 0).length();
  const period = 2 * Math.PI * Math.sqrt(r ** 3 / perAu(gmKm3S2));
  if (entry.stepDays / period < MIN_REVOLUTIONS_PER_STEP) return gmKm3S2;
  const [ra, dec] = [planet.poleRaDeg, planet.poleDecDeg].map(
    (deg) => (deg * Math.PI) / 180
  );
  const [ex, ey, ez] = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const flat = {
    j2: planet.j2,
    j4: planet.j4,
    radiusAU: planet.radiusKm / KM_PER_AU,
    pole: {
      x: ex,
      y: Math.cos(OBLIQUITY) * ey + Math.sin(OBLIQUITY) * ez,
      z: Math.cos(OBLIQUITY) * ez - Math.sin(OBLIQUITY) * ey,
    },
  };
  /** Avance médiane de la lune sur l'échantillon suivant, le long de sa route, sur soixante intervalles répartis. */
  const lead = (factor) => {
    const miss = Array.from({ length: 60 }, (_, k) => {
      const index = Math.floor(((k + 0.5) / 60) * (entry.sampleCount - 2));
      return propagateOblate(
        at(index, 0),
        at(index, 3),
        entry.stepDays,
        perAu(gmKm3S2 * factor),
        flat,
        undefined,
        undefined,
        MOON_STEP_FRACTION
      )
        .sub(at(index + 1, 0))
        .dot(at(index + 1, 3).normalize());
    });
    return miss.sort((a, b) => a - b)[30];
  };
  const slope = (lead(1 + 1e-6) - lead(1)) / 1e-6;
  let factor = 1 - lead(1) / slope;
  factor -= lead(factor) / slope;
  return Math.abs(factor - 1) > MASS_TOLERANCE
    ? Number((gmKm3S2 * factor).toPrecision(9))
    : gmKm3S2;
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
  delete entry.orbitGmFrom;
  if (orbitGm) {
    entry.orbitGmKm3S2 = massOfFile(
      entry,
      orbitGm,
      oblatenessOf(entry.center, snapshot)
    );
    if (entry.orbitGmKm3S2 !== orbitGm) entry.orbitGmFrom = 'file';
  } else delete entry.orbitGmKm3S2;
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

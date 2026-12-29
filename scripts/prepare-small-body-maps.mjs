#!/usr/bin/env node
/* global Buffer, console, fetch, process */
/**
 * CARTES DE PETITS CORPS SURVOLÉS, mises au repère de leur modèle livré (2026-12-26) : Tempel 1, Hartley 2, Šteins, puis Phœbé.
 *
 *   node scripts/prepare-small-body-maps.mjs [--only <corps>]
 *
 * Entrée et sortie dans `.cache/small-body-maps/` ; la sortie (`<corps>_map.png`) est la source que lit
 * `scripts/import-textures.mjs`. Quatre étapes, chacune mesurée :
 *
 * 1. SOURCE : son empreinte est vérifiée, et le cadre d'une planche légendée est retiré (`crop`). Les deux mosaïques de comètes se téléchargent (nœud Small Bodies du PDS, à
 *    l'Université du Maryland) ; la carte de Šteins vient de l'archive de Stooke, que son serveur ne sert qu'à un
 *    navigateur : à y déposer à la main.
 * 2. VIDE : la région connexe qu'aucune image éclairée ne couvre passe à 0, que l'import peint d'une teinte unie
 *    (`lib/never-seen.mjs`). `emptyMax` est le niveau du vide lu sur l'histogramme : le bord de nuit en fait partie.
 * 3. ÉCLAIRAGE : la mosaïque est divisée par sa version lissée (`flattenDeg`), puis remise à sa moyenne. L'assombrissement
 *    du survol vers son terminateur disparaît, l'application calcule le sien ; le relief fin et les taches restent. Une
 *    variation d'albédo plus large que ce lissage disparaît aussi : ces cartes n'en mesurent pas (images filtrées,
 *    « moderately high-pass filtered » pour les comètes, « not suitable for photometric analysis » chez Stooke).
 * 4. REPÈRE : la carte est tournée au repère du MODÈLE LIVRÉ, `rollDeg` autour du pôle ou les axes principaux que
 *    `decimate-shape-model.mjs --principal` a appliqués au même fichier.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { neverSeenMask } from './lib/never-seen.mjs';
import { alignToPrincipalAxes } from './lib/principal-axes.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, '.cache/small-body-maps');
const UMD = 'https://pdssbn.astro.umd.edu/holdings';
const D = Math.PI / 180;

const TARGETS = [
  {
    // Le DSK livré EST le modèle de cette carte : rayon contre fichier officiel, corrélation 1,0000 à 0° (0,990 à 4°).
    // 0 au centre, Est à droite : le cratère rond qui définit le méridien y tombe à 0,4° O, 30° S.
    body: 'tempel-1',
    file: 'tempel1_8ppd_imagemosaic.png',
    url: `${UMD}/dif-c-hriv_its_mri-5-tempel1-shape-v2.0/document/tempel1_8ppd_imagemosaic.png`,
    sha256: 'e41d08c437f804fb2cb6da292d38ef10e603abc9eb819171ebe3644b3ba37d4a',
    emptyMax: 40,
    flattenDeg: 20,
  },
  {
    // Même fichier de forme que le modèle livré, mais le modèle est dans ses axes principaux (le pôle du fichier est le
    // long du noyau). 0 au centre, Est à droite : axes imprimés sur la version légendée de la même mosaïque.
    body: 'hartley-2',
    file: 'hartley2_8ppd_imagemosaic1.png',
    url: `${UMD}/dif-c-hriv_mri-5-hartley2-shape-v1.0/document/hartley2_8ppd_imagemosaic1.png`,
    sha256: 'f5a5ccc7ca4e3e58d701ef8709367489d926bf2a3360b16fb796a53b921228c7',
    emptyMax: 30,
    flattenDeg: 20,
    principalOf: join(ROOT, '.cache/shapes/hartley2_2012_plan.tab'),
  },
  {
    // La carte suit le méridien de Leyrat et al. (2010), le modèle celui du cratère Spinel : 201° entre les deux, MESURÉS
    // (`src/config/smallBodyMapFrame.test.ts` : l'ombrage, et la moitié photographiée du modèle, qui a seule du relief).
    body: 'steins',
    file: 'steins_cylindrical_mosaic.jpg',
    archive:
      'MULTI_SA_MULTI_6_STOOKEMAPS_V3_0.zip, document/2867steins/ (https://sbn.psi.edu)',
    sha256: '3362a9e73ddf7b4d11e9a4a2076e9c181d1c3e6e70a2ff71f742e27b6a96e9c9',
    emptyMax: 30,
    flattenDeg: 20,
    rollDeg: 201,
  },
  {
    // La carte de l'équipe des caméras de Cassini, publiée avec son titre et ses graduations : le cadre se retire. 8 px par degré,
    // LU sur les graduations (0° en x = 1629 et y = 903) ; 2 880 px à 233 m font bien le tour d'une lune de 106,8 km de rayon.
    // 0 au centre, Est à droite : les cratères nommés par l'UAI (Jason, Admetus, Canthus) y tombent sur leurs cuvettes.
    body: 'phoebe',
    file: 'PIA07775_orig.jpg',
    url: 'https://images-assets.nasa.gov/image/PIA07775/PIA07775~orig.jpg',
    sha256: 'f9ba2bfa28d4d9ac54efe91407bc0ed4feee612d3005c83694922c56ba31d080',
    crop: { left: 189, top: 183, width: 2880, height: 1440 },
    emptyMax: 10,
    flattenDeg: 20,
  },
];

async function source(target) {
  const path = join(DIR, target.file);
  if (!existsSync(path)) {
    if (!target.url)
      throw new Error(`${path} absent : à extraire de ${target.archive}`);
    mkdirSync(DIR, { recursive: true });
    const answer = await fetch(target.url);
    if (!answer.ok) throw new Error(`HTTP ${answer.status} : ${target.url}`);
    writeFileSync(path, Buffer.from(await answer.arrayBuffer()));
  }
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
  if (sha !== target.sha256)
    throw new Error(`${path} : empreinte ${sha}, attendue ${target.sha256}`);
  return path;
}

/** Les axes principaux du fichier « lat lon rayon drapeau », calculés comme le modèle livré. */
function principalAxes(path) {
  const rows = readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number));
  const [vertexCount, plateCount] = rows[0];
  const pos = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) {
    const [lat, lon, r] = rows[i + 1];
    // Repère de la scène : (x, y, z) → (x, z, −y), comme `--z-up`.
    pos[i * 3] = r * Math.cos(lat * D) * Math.cos(lon * D);
    pos[i * 3 + 1] = r * Math.sin(lat * D);
    pos[i * 3 + 2] = -r * Math.cos(lat * D) * Math.sin(lon * D);
  }
  const plates = rows
    .slice(vertexCount + 1)
    .filter((r) => r.length >= 3)
    .slice(0, plateCount)
    .map((r) => r.slice(-3));
  const base = Math.min(...plates.map((p) => Math.min(...p)));
  const index = Uint32Array.from(plates.flat(), (v) => v - base);
  return alignToPrincipalAxes(pos, index, plates.length);
}

/** Moyenne pondérée par le cosinus de la latitude, sur les pixels vus. */
function mean(values, seen, width, height) {
  let sum = 0;
  let weight = 0;
  for (let y = 0; y < height; y++) {
    const w = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!seen[i]) continue;
      sum += w * values[i];
      weight += w;
    }
  }
  return sum / weight;
}

/** Version lissée d'une carte, sur la SPHÈRE et sur les seuls pixels vus : grille de 2°, écart-type `sigma` en degrés. */
function smooth(map, seen, width, height, sigma) {
  const W = 180;
  const H = 90;
  const sum = new Float64Array(W * H);
  const count = new Float64Array(W * H);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!seen[i]) continue;
      const c = Math.floor((y * H) / height) * W + Math.floor((x * W) / width);
      sum[c] += map[i];
      count[c] += 1;
    }
  const dir = Array.from({ length: W * H }, (_, c) => {
    const lat = (90 - ((Math.floor(c / W) + 0.5) * 180) / H) * D;
    const lon = (((c % W) + 0.5) * 2 - 180) * D;
    return [
      Math.cos(lat) * Math.cos(lon),
      Math.cos(lat) * Math.sin(lon),
      Math.sin(lat),
      Math.cos(lat) / ((width / W) * (height / H)),
    ];
  });
  const k = 1 / (sigma * D) ** 2;
  const cut = Math.cos(3 * sigma * D);
  const used = dir.map((d, c) => [d, c]).filter(([, c]) => count[c] > 0);
  return Float64Array.from(dir, (p) => {
    let a = 0;
    let w = 0;
    for (const [q, c] of used) {
      const co = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      if (co < cut) continue;
      const e = q[3] * Math.exp((co - 1) * k);
      a += e * sum[c];
      w += e * count[c];
    }
    return w > 0 ? a / w : 0;
  });
}

/** Valeur interpolée d'une grille de longitude et latitude, longitude cyclique. */
function sample(grid, W, H, u, v) {
  const x = u * W - 0.5;
  const y = Math.max(0, Math.min(H - 1, v * H - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.min(H - 2, Math.floor(y));
  const fx = x - x0;
  const fy = y - y0;
  const at = (i, j) => grid[j * W + (((i % W) + W) % W)];
  return (
    (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
    (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  );
}

async function prepare(target) {
  const image = sharp(await source(target));
  if (target.crop) image.extract(target.crop);
  const { data, info } = await image
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const { mask, share } = neverSeenMask(
    data,
    width,
    height,
    1,
    3,
    target.emptyMax
  );
  const seen = Uint8Array.from(mask, (m) => 1 - m);
  const level = mean(data, seen, width, height);
  const low = smooth(data, seen, width, height, target.flattenDeg);
  const flat = new Float64Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!seen[i]) continue;
      const base = sample(low, 180, 90, (x + 0.5) / width, (y + 0.5) / height);
      flat[i] = Math.max(3, Math.min(255, (data[i] * level) / base));
    }

  // Direction de la carte pour chaque direction du modèle (pôle sur Z).
  const axes = target.principalOf ? principalAxes(target.principalOf) : null;
  const toMap = (x, y, z) => {
    if (axes) {
      // Scène (x, z, −y), puis l'inverse de la rotation du modèle, puis retour au pôle sur Z.
      const [a, b, c] = [x, z, -y];
      const s = [0, 1, 2].map(
        (k) => axes.ex[k] * a + axes.ey[k] * b + axes.ez[k] * c
      );
      return [s[0], -s[2], s[1]];
    }
    const roll = (target.rollDeg ?? 0) * D;
    return [
      x * Math.cos(roll) - y * Math.sin(roll),
      x * Math.sin(roll) + y * Math.cos(roll),
      z,
    ];
  };
  const out = Buffer.alloc(width * height);
  let kept = 0;
  let area = 0;
  for (let y = 0; y < height; y++) {
    const lat = (90 - ((y + 0.5) * 180) / height) * D;
    for (let x = 0; x < width; x++) {
      const lon = (((x + 0.5) * 360) / width - 180) * D;
      const m = toMap(
        Math.cos(lat) * Math.cos(lon),
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat)
      );
      const u = (Math.atan2(m[1], m[0]) / D + 180) / 360;
      const v = (90 - Math.asin(Math.max(-1, Math.min(1, m[2]))) / D) / 180;
      area += Math.cos(lat);
      const near =
        Math.min(height - 1, Math.floor(v * height)) * width +
        (Math.floor(u * width) % width);
      if (!seen[near]) continue;
      kept += Math.cos(lat);
      out[y * width + x] = Math.max(
        3,
        Math.round(sample(flat, width, height, u, v))
      );
    }
  }
  const path = join(DIR, `${target.body}_map.png`);
  await sharp(out, { raw: { width, height, channels: 1 } })
    .png()
    .toFile(path);
  console.log(
    `${target.body} : ${width} × ${height}, vu ${((1 - share) * 100).toFixed(1)} % (${((kept / area) * 100).toFixed(1)} % après la marge), niveau moyen ${level.toFixed(0)}${axes ? `, pôle du fichier à ${axes.tilt.toFixed(1)}° de l'axe d'inertie` : ''} → ${path}`
  );
}

const at = process.argv.indexOf('--only');
const only = at === -1 ? null : process.argv[at + 1];
for (const target of TARGETS)
  if (!only || only === target.body) await prepare(target);

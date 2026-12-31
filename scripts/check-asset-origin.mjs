#!/usr/bin/env node
/* global console, process, fetch, setTimeout */
/**
 * AVANT un déploiement : chaque gros fichier de la build existe-t-il sur l'origine qui les sert,
 * à la même taille ?
 *
 * `VITE_ASSET_ORIGIN` fait lire textures, modèles et éphémérides ailleurs que sur le site
 * (`src/config/assetOrigin.ts`). Un site déployé vers une origine qui n'a pas le fichier rend des
 * 404 que le navigateur ne distingue pas d'un refus CORS ; une texture réécrite sous le même nom
 * mais pas recopiée en rendrait l'ANCIENNE sans rien dire. Les `.bin` d'éphémérides portent leur
 * hachage (un fichier absent se voit), les textures ont un nom stable (seule la taille trahit).
 *
 * Deux origines : `VITE_ASSET_ORIGIN` (éphémérides, lues par `Range`) et `VITE_STATIC_ORIGIN`
 * (textures et modèles). Sans `VITE_ASSET_ORIGIN` il n'y a rien à vérifier et le script sort en code 0.
 * Les tuiles d'IMMEUBLES (2026-12-30) ne sont pas dans la build : leurs manifestes, si, avec la taille de chacune.
 * Une ville au manifeste publié sans ses tuiles se choisirait dans l'application et ne montrerait rien. Sur une
 * répétition (`workflow_dispatch`), qui ne publie pas, ce manque-là AVERTIT ; avant une publication, il bloque.
 *
 * Sortie : 0 tout est là, 1 manque ou taille différente, 2 origine illisible.
 */
import { readdir, readFile } from 'node:fs/promises';
import { statSync } from 'node:fs';
import { Agent, request } from 'node:https';
import { join, relative, sep } from 'node:path';

const clean = (v) => (v ?? '').trim().replace(/\/+$/, '');
const ORIGIN = clean(process.env.VITE_ASSET_ORIGIN);
// Textures et modèles : origine statique (Cloudflare), à défaut celle des éphémérides.
const STATIC = clean(process.env.VITE_STATIC_ORIGIN) || ORIGIN;
const originOf = (path) =>
  path.startsWith('assets/ephemerides/') ||
  path.startsWith('assets/buildings/') ||
  path.startsWith('assets/polar-heights/')
    ? ORIGIN
    : STATIC;
const ROOT = process.env.DIST_DIR ?? 'dist';
const DIRS = ['assets/textures', 'assets/models', 'assets/ephemerides'];
/** Loin de l'origine, chaque requête attend surtout l'aller-retour : 12 à la fois prenaient 110 s sur GitHub (2026-12-31). */
const CONCURRENCY = 32;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

/**
 * Les tuiles de hauteurs qu'un manifeste de calotte polaire annonce : une tuile existe quand elle touche le disque de son niveau, la règle du
 * cuiseur (`polarTileNearestKm`, `src/core/polarGrid.ts`). Leur nombre et leur poids sont confrontés à ceux du manifeste.
 */
export function polarTiles(manifest) {
  const { grid, intervals, apron, directory, levels } = manifest;
  const size = 32 + (intervals + 1 + 2 * apron) ** 2 * 2;
  const tiles = [];
  for (const { level, withinKm } of levels) {
    const spanKm = grid.rootSpanKm / 2 ** level;
    const half = 2 ** (level - grid.baseLevel);
    const near = (index) => Math.max(0, index - half, half - index - 1);
    for (let row = 0; row < 2 * half; row += 1)
      for (let column = 0; column < 2 * half; column += 1)
        if (Math.hypot(near(row), near(column)) * spanKm < withinKm)
          tiles.push([`${directory}/${level}/${row}/${column}.hgt`, size]);
  }
  if (tiles.length !== manifest.tiles || tiles.length * size !== manifest.bytes)
    throw new Error(
      `${directory} : ${tiles.length} tuiles attendues, ${manifest.tiles} annoncées`
    );
  // L'image, quand elle est cuite avec le relief : ses poids sont au manifeste, niveau par niveau, ligne par ligne.
  const { images } = manifest;
  if (images) {
    const sizes = images.sizes.split(' ').map(Number);
    const pictures = [];
    for (let level = grid.baseLevel; level <= images.finest; level += 1) {
      const spanKm = grid.rootSpanKm / 2 ** level;
      const half = 2 ** (level - grid.baseLevel);
      const near = (index) => Math.max(0, index - half, half - index - 1);
      for (let row = 0; row < 2 * half; row += 1)
        for (let column = 0; column < 2 * half; column += 1)
          if (Math.hypot(near(row), near(column)) * spanKm < images.outerKm)
            pictures.push([
              `${directory}/${level}/${row}/${column}.jpg`,
              sizes[pictures.length],
            ]);
    }
    if (pictures.length !== images.tiles || sizes.length !== images.tiles)
      throw new Error(
        `${directory} : ${pictures.length} images attendues, ${images.tiles} annoncées`
      );
    tiles.push(...pictures);
  }
  return tiles;
}

/** Les tuiles que chaque manifeste d'immeubles annonce : chemin et taille. */
export function buildingTiles(manifest) {
  return manifest.tiles.map((tile) => [
    `${manifest.directory}/${manifest.zoom}/${tile.column}/${tile.row}.bin`,
    tile.bytes,
  ]);
}

/** Compare ce que la build porte à ce que l'origine annonce, et nomme chaque écart. */
export function compareFiles(local, remote) {
  const problems = [];
  for (const [path, size] of local) {
    const seen = remote.get(path);
    if (seen === undefined) problems.push(`absent de l'origine : ${path}`);
    else if (seen !== size)
      problems.push(
        `taille ${seen} sur l'origine, ${size} dans la build : ${path}`
      );
  }
  return problems;
}

/**
 * Une requête HEAD sur une connexion GARDÉE. `fetch` ferme la sienne après chaque HEAD : neuf mille poignées de main, 340 s sur une
 * machine de GitHub loin de l'origine, assez pour que la limite du job coupe une répétition verte (2026-12-31).
 */
const agent = new Agent({ keepAlive: true, maxSockets: CONCURRENCY });
const head = (url) =>
  new Promise((done, fail) => {
    const asked = request(
      url,
      {
        method: 'HEAD',
        agent,
        timeout: 30_000,
        headers: { 'Accept-Encoding': 'identity' },
      },
      (response) => {
        response.resume();
        done({
          status: response.statusCode,
          length: response.headers['content-length'],
        });
      }
    );
    asked.on('timeout', () => asked.destroy(new Error('sans réponse en 30 s')));
    asked.on('error', fail);
    asked.end();
  });

/**
 * La taille annoncée d'un fichier : un nombre, `undefined` si l'en-tête manque, `null` pour un
 * 404. Une connexion qui expire est REPRISE (mesuré le 2026-10-24 : une requête sur ~480 expirait
 * sans raison depuis un poste Windows), puis l'erreur est rendue, jamais avalée.
 */
async function remoteSize(path, attempts = 4) {
  let last;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const { status, length } = await head(`${originOf(path)}/${path}`);
      if (status === 404) return null;
      if (status !== 200) throw new Error(`HTTP ${status}`);
      return length === undefined ? undefined : Number(length);
    } catch (error) {
      last = error;
      await new Promise((done) => setTimeout(done, 400 * attempt));
    }
  }
  throw last;
}

async function main() {
  if (!ORIGIN && !STATIC) {
    console.log('VITE_ASSET_ORIGIN vide : rien à vérifier.');
    return 0;
  }
  const local = new Map();
  for (const dir of DIRS)
    for await (const file of walk(join(ROOT, dir)))
      local.set(relative(ROOT, file).split(sep).join('/'), statSync(file).size);
  if (local.size === 0) {
    console.error(`aucun fichier lourd dans ${ROOT} : la build manque ?`);
    return 2;
  }
  if (ORIGIN) {
    const index = join(ROOT, 'assets/buildings/index.json');
    for (const set of JSON.parse(await readFile(index, 'utf-8')).sets)
      for (const [path, size] of buildingTiles(
        JSON.parse(await readFile(join(ROOT, set.manifest), 'utf-8'))
      ))
        local.set(path, size);
  }
  if (ORIGIN)
    for await (const file of walk(join(ROOT, 'assets/polar-heights')))
      for (const [path, size] of polarTiles(
        JSON.parse(await readFile(file, 'utf-8'))
      ))
        local.set(path, size);
  const remote = new Map();
  const queue = [...local.keys()];
  let unreadable = 0;
  let firstError = '';
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let path = queue.pop(); path; path = queue.pop()) {
        try {
          const size = await remoteSize(path);
          if (size === undefined) remote.set(path, local.get(path));
          else if (size !== null) remote.set(path, size);
        } catch (error) {
          unreadable += 1;
          firstError ||= String(error?.cause?.code ?? error?.message ?? error);
        }
      }
    })
  );
  agent.destroy();
  if (unreadable > 0) {
    console.error(
      `${unreadable} requêtes sans réponse : origine ${ORIGIN} ou ${STATIC} injoignable ?`
    );
    return 2;
  }
  const problems = compareFiles(local, remote);
  if (problems.length) {
    console.error(
      `${problems.length} écart(s) entre la build et ses origines :`
    );
    for (const p of problems.slice(0, 20)) console.error(`  ${p}`);
    if (
      process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      problems.every((p) => / : assets\/(buildings|polar-heights)\//.test(p))
    ) {
      console.log(
        `::warning::${problems.length} tuiles à envoyer avant de fusionner`
      );
      return 0;
    }
    return 1;
  }
  console.log(
    `${local.size} fichiers lourds présents sur ${[...new Set([ORIGIN, STATIC])].join(' et ')}, tailles identiques.`
  );
  return 0;
}

if (
  import.meta.url === `file://${process.argv[1].split(sep).join('/')}` ||
  process.argv[1]?.endsWith('check-asset-origin.mjs')
)
  process.exitCode = await main();

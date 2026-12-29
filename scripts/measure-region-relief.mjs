#!/usr/bin/env node
/* global console, process, fetch, Buffer */
/**
 * LA RÉGION ET LE RELIEF QUI LA PORTE (GAL-REGIONAL-EXPLORATION-001) : mesure, sans rien écrire dans le dépôt.
 *
 *   node scripts/measure-region-relief.mjs --only <id> [--origin https://galaxy.adrianguichard.dev] [--json]
 *
 * Deux questions, deux réponses distinctes (ne jamais les confondre) :
 *   1. QUELLE RÉSOLUTION de relief porte la région ? Le niveau et la finesse (pixels par degré) de la tuile de
 *      hauteurs que le moteur retiendrait (`heightTileFor`, le même choix que l'imagerie), face à ceux de l'image.
 *      Une image à 5 m posée sur un relief à 500 m est une image DRAPÉE sur un relief grossier : c'est dit, pas caché.
 *   2. L'image est-elle RECALÉE sur ce relief ? On ramène l'image à la maille du relief (moyenne sur l'empreinte
 *      de chaque cellule), puis on cherche le décalage entier (en cellules de relief) qui maximise la corrélation
 *      entre la luminosité et la PENTE du relief le long de l'axe est-ouest (la direction d'éclairage des clichés
 *      est proche de cet axe : un éclairage rasant dessine la pente). Un recalage correct met le maximum à (0, 0) ;
 *      un décalage d'une cellule de relief ou plus serait une région posée à côté de son relief.
 *
 * La mesure a une limite écrite : la corrélation luminosité/pente dépend de l'éclairage (le signe et la force
 * changent d'une scène à l'autre, la valeur absolue est retenue) et de la finesse du relief (500 m par cellule
 * sur la Lune hors des aires nommées, 2 km sur Mars hors des aires nommées). Elle détecte un décalage de l'ordre
 * de la cellule de relief, jamais un écart de quelques pixels d'image.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { sourceCoordinates } from './pds-region.mjs';
import { downloadSource, loadRegionSource } from './region-source.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const origin = args.includes('--origin')
  ? args[args.indexOf('--origin') + 1]
  : 'https://galaxy.adrianguichard.dev';
const asJson = args.includes('--json');
if (!only) {
  console.error('usage : --only <id> [--origin <url>] [--json]');
  process.exit(1);
}

const recipe = JSON.parse(
  readFileSync(join(ROOT, 'scripts', 'imagery-tile-targets.json'), 'utf8')
);
const target = recipe.targets[only];
if (!target?.region) throw new Error(`${only} : pas une région`);
const manifest = JSON.parse(
  readFileSync(
    join(ROOT, 'public', 'assets', 'imagery', only, 'manifest.json'),
    'utf8'
  )
);

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': join(ROOT, 'src') } },
});
const { decodeHeightTile } = await loader.ssrLoadModule(
  '/src/core/heightTile.ts'
);
const { heightTileFor } = await loader.ssrLoadModule(
  '/src/core/heightPyramid.ts'
);
const { tileIndexAt } = await loader.ssrLoadModule('/src/core/tilePyramid.ts');
await loader.close();

const heightManifest = JSON.parse(
  readFileSync(
    join(
      ROOT,
      'public',
      'assets',
      'height-tiles',
      target.body,
      'manifest.json'
    ),
    'utf8'
  )
);
// Les entrées de couverture au format que lit `heightTileFor` : { levels, bounds? }.
const coverage = heightManifest.coverage.map((entry) => ({
  levels: entry.levels ?? [entry.level],
  bounds: entry.bounds,
  entry,
}));

const file = await downloadSource(
  target.source.url,
  target.source.bytes,
  join(ROOT, '.cache', 'imagery-bake')
);
const src = await loadRegionSource(file, target.source);
const lonEast = src.lonWest + (src.width - 1) / src.pixelsPerDegreeLon;
const latSouth = src.latTop - (src.height - 1) / src.pixelsPerDegree;

// Le niveau de relief retenu au centre de la région, au niveau fin de l'imagerie.
const centre = tileIndexAt(
  manifest.maxLevel,
  (src.latTop + latSouth) / 2,
  (src.lonWest + lonEast) / 2,
  manifest.matrix
);
const pick = heightTileFor(centre, coverage, manifest.matrix);
if (!pick) throw new Error(`${only} : aucun relief ne couvre la région`);
const L = pick.index.level;
const reliefPpd = (heightManifest.matrix.tileSizePx * 2 * 2 ** L) / 360;
const imagePpd = src.pixelsPerDegree;

const cache = new Map();
async function heightTile(row, column) {
  const key = `${row}/${column}`;
  if (cache.has(key)) return cache.get(key);
  // Les tuiles de hauteurs sont des fichiers du site (`public/`), pas de l'origine des données : lecture locale,
  // puis repli sur le site publié (`--origin`).
  const local = join(
    ROOT,
    'public',
    heightManifest.directory,
    String(L),
    String(row),
    `${column}.hgt`
  );
  let bytes;
  if (existsSync(local)) bytes = readFileSync(local);
  else {
    const url = `${origin}/${heightManifest.directory}/${L}/${row}/${column}.hgt`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const tile = decodeHeightTile(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    { level: L, row, column }
  );
  cache.set(key, tile);
  return tile;
}

// Grille du relief : cellules de côté 1 / reliefPpd, de la région, au centre des échantillons.
const step = 1 / reliefPpd;
const cols = Math.floor((lonEast - src.lonWest) / step) - 1;
const rows = Math.floor((src.latTop - latSouth) / step) - 1;
if (cols < 16 || rows < 16) {
  // Une région plus étroite que seize cellules de relief n'a pas de pente à corréler : le dire, ne pas inventer.
  const out = {
    id: only,
    reliefLevel: L,
    reliefSourcePixelsPerDegree: pick.entry.entry.sourcePixelsPerDegree ?? null,
    reliefArea: pick.entry.entry.area?.name ?? 'global',
    imagePixelsPerDegree: Number(imagePpd.toFixed(1)),
    cells: { cols, rows },
    verdict: `non mesurable : ${cols} x ${rows} cellules de relief, moins de 16`,
  };
  console.log(asJson ? JSON.stringify(out) : JSON.stringify(out, null, 2));
  process.exit(0);
}
const tileDeg = 180 / 2 ** L;
const samples = heightManifest.format.samples;
async function heightAt(lat, lon) {
  const column = Math.floor((lon + 180) / tileDeg);
  const row = Math.floor((90 - lat) / tileDeg);
  const tile = await heightTile(row, column);
  const fx = ((lon + 180 - column * tileDeg) / tileDeg) * (samples - 1);
  const fy = ((90 - lat - row * tileDeg) / tileDeg) * (samples - 1);
  const x0 = Math.min(samples - 2, Math.floor(fx));
  const y0 = Math.min(samples - 2, Math.floor(fy));
  const ax = fx - x0;
  const ay = fy - y0;
  const v = (x, y) => tile.values[y * samples + x];
  const m =
    (1 - ax) * (1 - ay) * v(x0, y0) +
    ax * (1 - ay) * v(x0 + 1, y0) +
    (1 - ax) * ay * v(x0, y0 + 1) +
    ax * ay * v(x0 + 1, y0 + 1);
  return m * tile.quantumMetres + tile.offsetMetres;
}

const H = new Float64Array(cols * rows);
const I = new Float64Array(cols * rows);
const SUB = 4;
for (let r = 0; r < rows; r += 1)
  for (let c = 0; c < cols; c += 1) {
    const lat = src.latTop - (r + 1) * step;
    const lon = src.lonWest + (c + 1) * step;
    H[r * cols + c] = await heightAt(lat, lon);
    let sum = 0;
    let n = 0;
    for (let sy = 0; sy < SUB; sy += 1)
      for (let sx = 0; sx < SUB; sx += 1) {
        const la = lat + (0.5 - (sy + 0.5) / SUB) * step;
        const lo = lon + ((sx + 0.5) / SUB - 0.5) * step;
        const { x, y } = sourceCoordinates(src, la, lo);
        const xi = Math.round(x);
        const yi = Math.round(y);
        if (xi < 0 || yi < 0 || xi >= src.width || yi >= src.height) continue;
        const value = src.data[yi * src.width + xi];
        if (!(value > -1e30) || Number.isNaN(value)) continue;
        sum += value;
        n += 1;
      }
    I[r * cols + c] = n >= (SUB * SUB) / 2 ? sum / n : Number.NaN;
  }

// Pentes du relief (différences centrées) est-ouest et nord-sud, puis filtre passe-haut des trois grilles
// (moins la moyenne d'une fenêtre de 9 x 9 cellules) : l'albédo et les grandes pentes régionales dominent
// sinon la corrélation, et ce qu'on cherche est le dessin de l'éclairage rasant sur le relief LOCAL.
const slopeX = new Float64Array(cols * rows).fill(Number.NaN);
const slopeY = new Float64Array(cols * rows).fill(Number.NaN);
for (let r = 1; r < rows - 1; r += 1)
  for (let c = 1; c < cols - 1; c += 1) {
    slopeX[r * cols + c] = H[r * cols + c + 1] - H[r * cols + c - 1];
    slopeY[r * cols + c] = H[(r + 1) * cols + c] - H[(r - 1) * cols + c];
  }
function highPass(grid, half = 4) {
  const out = new Float64Array(cols * rows).fill(Number.NaN);
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1) {
      const v = grid[r * cols + c];
      if (Number.isNaN(v)) continue;
      let sum = 0;
      let n = 0;
      for (
        let rr = Math.max(0, r - half);
        rr <= Math.min(rows - 1, r + half);
        rr += 1
      )
        for (
          let cc = Math.max(0, c - half);
          cc <= Math.min(cols - 1, c + half);
          cc += 1
        ) {
          const w = grid[rr * cols + cc];
          if (!Number.isNaN(w)) {
            sum += w;
            n += 1;
          }
        }
      out[r * cols + c] = v - sum / n;
    }
  return out;
}
const Ihp = highPass(I);
const SXhp = highPass(slopeX);
const SYhp = highPass(slopeY);

/**
 * Corrélation MULTIPLE de la luminosité (passe-haut) avec les deux pentes (passe-haut) décalées de (dx, dy)
 * cellules : on ne suppose pas la direction du Soleil, la régression la trouve (a·pente_est + b·pente_sud).
 */
function correlation(dx, dy) {
  let n = 0;
  let sy = 0;
  let syy = 0;
  let s1 = 0;
  let s2 = 0;
  let s11 = 0;
  let s22 = 0;
  let s12 = 0;
  let s1y = 0;
  let s2y = 0;
  for (let r = 5; r < rows - 5; r += 1)
    for (let c = 5; c < cols - 5; c += 1) {
      const y = Ihp[r * cols + c];
      const x1 = SXhp[(r + dy) * cols + (c + dx)];
      const x2 = SYhp[(r + dy) * cols + (c + dx)];
      if (Number.isNaN(y) || Number.isNaN(x1) || Number.isNaN(x2)) continue;
      n += 1;
      sy += y;
      syy += y * y;
      s1 += x1;
      s2 += x2;
      s11 += x1 * x1;
      s22 += x2 * x2;
      s12 += x1 * x2;
      s1y += x1 * y;
      s2y += x2 * y;
    }
  if (n < 50) return { n, r: Number.NaN };
  const c11 = s11 - (s1 * s1) / n;
  const c22 = s22 - (s2 * s2) / n;
  const c12 = s12 - (s1 * s2) / n;
  const c1y = s1y - (s1 * sy) / n;
  const c2y = s2y - (s2 * sy) / n;
  const cyy = syy - (sy * sy) / n;
  const det = c11 * c22 - c12 * c12;
  if (!(det > 0) || !(cyy > 0)) return { n, r: Number.NaN };
  const b1 = (c1y * c22 - c2y * c12) / det;
  const b2 = (c2y * c11 - c1y * c12) / det;
  const explained = b1 * c1y + b2 * c2y;
  return { n, r: Math.sqrt(Math.max(0, explained / cyy)) };
}

const RANGE = 3;
const grid = [];
let best = { dx: 0, dy: 0, r: 0, abs: 0 };
for (let dy = -RANGE; dy <= RANGE; dy += 1)
  for (let dx = -RANGE; dx <= RANGE; dx += 1) {
    const { r, n } = correlation(dx, dy);
    grid.push({ dx, dy, r: Number(r.toFixed(3)), n });
    if (Math.abs(r) > best.abs) best = { dx, dy, r, abs: Math.abs(r) };
  }
const zero = grid.find((g) => g.dx === 0 && g.dy === 0);
const metresPerCell =
  (step * Math.PI * (target.body === 'moon' ? 1737.4 : 3396.19) * 1000) / 180;
const result = {
  id: only,
  reliefLevel: L,
  reliefPixelsPerDegree: Number(reliefPpd.toFixed(1)),
  reliefSourcePixelsPerDegree: pick.entry.entry.sourcePixelsPerDegree ?? null,
  reliefCellMetres: Math.round(metresPerCell),
  reliefSource: pick.entry.entry.sourceProductId ?? null,
  reliefArea: pick.entry.entry.area?.name ?? 'global',
  imagePixelsPerDegree: Number(imagePpd.toFixed(1)),
  imageToReliefRatio: Number((imagePpd / reliefPpd).toFixed(1)),
  cells: { cols, rows },
  correlationAtZero: zero.r,
  // Le pic doit se détacher : la corrélation à une cellule d'écart (moyenne des quatre voisines) et à trois cellules
  // (moyenne de l'anneau extérieur du carré de recherche).
  correlationAtOneCell: Number(
    (
      grid
        .filter((g) => Math.abs(g.dx) + Math.abs(g.dy) === 1)
        .reduce((a, g) => a + g.r, 0) / 4
    ).toFixed(3)
  ),
  correlationAtThreeCells: Number(
    grid
      .filter((g) => Math.max(Math.abs(g.dx), Math.abs(g.dy)) === RANGE)
      .reduce((a, g, _, all) => a + g.r / all.length, 0)
      .toFixed(3)
  ),
  bestShiftCells: { dx: best.dx, dy: best.dy },
  bestShiftMetres: {
    east: Math.round(best.dx * metresPerCell),
    south: Math.round(best.dy * metresPerCell),
  },
  bestCorrelation: Number(best.r.toFixed(3)),
  verdict:
    best.dx === 0 && best.dy === 0
      ? 'recalée : le maximum est à (0, 0)'
      : Math.abs(zero.r) >= 0.9 * best.abs
        ? 'recalée à 10 % près : le décalage du maximum ne gagne pas plus de 10 % de corrélation'
        : 'À EXAMINER : le maximum est décalé',
};
if (asJson) console.log(JSON.stringify(result));
else console.log(JSON.stringify(result, null, 2));

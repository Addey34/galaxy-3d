#!/usr/bin/env node
/* global console, process, fetch, Buffer */
/**
 * L'APPARIEMENT DE CONTINUITÉ D'UNE RÉGION À SA BASE (GAL-REGIONAL-EXPLORATION-001), mesuré.
 *
 *   node scripts/region-tone-match.mjs --only <id>
 *
 * Même méthode que celle d'Apollo 11 (`imagery-tile-targets.json`, `moon-lroc-nac-apollo11-5m`) :
 * facteur = niveau moyen de la base / valeur moyenne de la région RÉDUITE à la maille de la base,
 * sur les échantillons communs (pixels de la base dont le centre tombe dans une zone VALIDE de la
 * région). Pour une NAC la valeur est une réflectance (le facteur devient `dnPerUnit`) ; pour la
 * CTX c'est un niveau 8 bits (le facteur est un gain sans unité). C'est une CONTINUITÉ visuelle,
 * pas un étalonnage radiométrique : l'éclairage des deux images diffère, la corrélation est écrite
 * à côté du facteur et ne le valide pas.
 *
 * La base est lue au niveau le plus fin du jeu de tuiles du corps (Trek), en luminance de Rec. 709
 * sur les niveaux sRGB bruts (comme la mesure d'Apollo 11). Rien n'est écrit : le résultat se reporte dans la recette
 * (`dnPerUnit`, `toneMatch`).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { sourceCoordinates } from './pds-region.mjs';
import { downloadSource, loadRegionSource } from './region-source.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RECIPE = join(ROOT, 'scripts', 'imagery-tile-targets.json');
const SOURCE_CACHE = join(ROOT, '.cache', 'imagery-bake');
const CACHE = join(ROOT, '.cache', 'tone-match');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
if (!only) {
  console.error('usage : --only <id>');
  process.exit(1);
}
mkdirSync(CACHE, { recursive: true });

const recipe = JSON.parse(readFileSync(RECIPE, 'utf8'));
const target = recipe.targets[only];
if (!target?.region) throw new Error(`${only} : pas une région`);

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': join(ROOT, 'src') } },
});
const load = (path) => loader.ssrLoadModule(path);
const { SURFACE_TILESETS } = await load('/src/config/surfaceTilesets.ts');
const { tileUrl } = await load('/src/core/tileUrl.ts');
const { tileBounds, tileIndexAt } = await load('/src/core/tilePyramid.ts');
await loader.close();

const base = SURFACE_TILESETS.get(target.body);
if (!base) throw new Error(`${target.body} : pas de base streamée`);

async function fetchTile(url) {
  const file = join(CACHE, createHash('sha1').update(url).digest('hex'));
  if (existsSync(file)) return readFileSync(file);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  writeFileSync(file, bytes);
  return bytes;
}

const file = await downloadSource(
  target.source.url,
  target.source.bytes,
  SOURCE_CACHE
);
const src = await loadRegionSource(file, target.source);
const lonEast = src.lonWest + (src.width - 1) / src.pixelsPerDegreeLon;
const latSouth = src.latTop - (src.height - 1) / src.pixelsPerDegree;

const level = base.maxLevel;
const lat0 = tileIndexAt(level, src.latTop, src.lonWest, base.matrix);
const lat1 = tileIndexAt(level, latSouth, lonEast, base.matrix);
const baseSamples = [];
for (let row = lat0.row; row <= lat1.row; row += 1)
  for (let column = lat0.column; column <= lat1.column; column += 1) {
    const index = { level, row, column };
    const bytes = await fetchTile(tileUrl(base.service, index));
    const { data, info } = await sharp(bytes)
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const bounds = tileBounds(index, base.matrix);
    const dLon = (bounds.east - bounds.west) / info.width;
    const dLat = (bounds.north - bounds.south) / info.height;
    for (let y = 0; y < info.height; y += 1) {
      const lat = bounds.north - (y + 0.5) * dLat;
      if (lat > src.latTop || lat < latSouth) continue;
      for (let x = 0; x < info.width; x += 1) {
        const lon = bounds.west + (x + 0.5) * dLon;
        if (lon < src.lonWest || lon > lonEast) continue;
        const i = (y * info.width + x) * info.channels;
        const r = data[i];
        const g = info.channels > 1 ? data[i + 1] : r;
        const b = info.channels > 2 ? data[i + 2] : r;
        // Zones sans donnée de la base (noir franc) : écartées.
        if (r === 0 && g === 0 && b === 0) continue;
        baseSamples.push({
          lat,
          lon,
          luma: 0.2126 * r + 0.7152 * g + 0.0722 * b,
          footprintLat: dLat,
          footprintLon: dLon,
        });
      }
    }
  }

// Valeur de la région moyennée sur l'empreinte du pixel de la base (sur-échantillonnage 8 x 8, nul = écarté).
const SUB = 8;
const pairs = [];
for (const s of baseSamples) {
  let sum = 0;
  let ok = true;
  for (let sy = 0; sy < SUB && ok; sy += 1)
    for (let sx = 0; sx < SUB; sx += 1) {
      const lat = s.lat + (0.5 - (sy + 0.5) / SUB) * s.footprintLat;
      const lon = s.lon + ((sx + 0.5) / SUB - 0.5) * s.footprintLon;
      const { x, y } = sourceCoordinates(src, lat, lon);
      const xi = Math.round(x);
      const yi = Math.round(y);
      if (xi < 0 || yi < 0 || xi >= src.width || yi >= src.height) {
        ok = false;
        break;
      }
      const v = src.data[yi * src.width + xi];
      if (!(v > -1e30) || Number.isNaN(v)) {
        ok = false;
        break;
      }
      sum += v;
    }
  if (ok) pairs.push([s.luma, sum / (SUB * SUB)]);
}
if (pairs.length < 50)
  throw new Error(`${only} : ${pairs.length} échantillons communs`);
const mean = (k) => pairs.reduce((a, p) => a + p[k], 0) / pairs.length;
const baseMean = mean(0);
const regionMean = mean(1);
let sxy = 0;
let sxx = 0;
let syy = 0;
for (const [a, b] of pairs) {
  sxy += (a - baseMean) * (b - regionMean);
  sxx += (a - baseMean) ** 2;
  syy += (b - regionMean) ** 2;
}
const factor = baseMean / regionMean;
const result = {
  id: only,
  baseTileset: base.id,
  baseLevel: level,
  baseMeanDn: Number(baseMean.toFixed(3)),
  regionMean: Number(regionMean.toPrecision(6)),
  samples: pairs.length,
  correlation: Number((sxy / Math.sqrt(sxx * syy)).toFixed(3)),
  factor: Number(factor.toPrecision(5)),
};
console.log(JSON.stringify(result, null, 2));

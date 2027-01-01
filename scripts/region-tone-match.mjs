#!/usr/bin/env node
/* global console, process */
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
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { openBase } from './region-base.mjs';
import { regionExtent, sourceCoordinates } from './pds-region.mjs';
import { fetchRegionSource, loadRegionSource } from './region-source.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RECIPE = join(ROOT, 'scripts', 'imagery-tile-targets.json');
const SOURCE_CACHE = join(ROOT, '.cache', 'imagery-bake');
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
if (!only) {
  console.error('usage : --only <id>');
  process.exit(1);
}

const recipe = JSON.parse(readFileSync(RECIPE, 'utf8'));
const target = recipe.targets[only];
if (!target?.region) throw new Error(`${only} : pas une région`);

const { base, tileIndexAt, readTile } = await openBase(
  target.body,
  target.fillFromBase?.region
);

const file = await fetchRegionSource(target.source, SOURCE_CACHE);
const src = await loadRegionSource(file, target.source);
const { lonEast, latSouth } = regionExtent(src);

const level = base.maxLevel;
// Une image posée dans une région plus large : ses tuiles seulement, la marge de la fenêtre déborde sur des voisines qui peuvent manquer.
const inner = target.fillFromBase?.region ? target.fillFromBase.limit : null;
const eps = 1e-7;
const lat0 = tileIndexAt(
  level,
  Math.min(src.latTop, (inner?.north ?? 90) - eps),
  Math.max(src.lonWest, (inner?.west ?? -180) + eps),
  base.matrix
);
const lat1 = tileIndexAt(
  level,
  Math.max(latSouth, (inner?.south ?? -90) + eps),
  Math.min(lonEast, (inner?.east ?? 180) - eps),
  base.matrix
);
const baseSamples = [];
// Une image fine couvre des centaines de tuiles : au-delà de douze millions de points, un sur n suffit à deux moyennes.
const stride = Math.ceil(
  Math.sqrt(
    ((lat1.row - lat0.row + 1) *
      (lat1.column - lat0.column + 1) *
      base.matrix.tileSizePx ** 2) /
      12e6
  )
);
for (let row = lat0.row; row <= lat1.row; row += 1)
  for (let column = lat0.column; column <= lat1.column; column += 1) {
    const index = { level, row, column };
    const { data, info, bounds } = await readTile(index);
    const dLon = (bounds.east - bounds.west) / info.width;
    const dLat = (bounds.north - bounds.south) / info.height;
    for (let y = 0; y < info.height; y += stride) {
      const lat = bounds.north - (y + 0.5) * dLat;
      if (lat > src.latTop || lat < latSouth) continue;
      for (let x = 0; x < info.width; x += stride) {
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

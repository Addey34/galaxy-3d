#!/usr/bin/env node
/* global Buffer */
/* global console, process */
/**
 * LES IMAGES CTX QUI COMPOSENT UNE FENÊTRE DU MOSAÏQUE (GAL-REGIONAL-EXPLORATION-001), lues dans la carte
 * des raccords (`*_SeamMap.shp/.dbf`) que le Murray Lab livre dans le ZIP de chaque quad : un polygone par
 * morceau d'image, avec son identifiant, son instant, son incidence, son heure locale. C'est la TRAÇABILITÉ
 * que le laboratoire revendique (« chaque pixel se remonte à son image »), employée ici pour donner à la
 * fiche un intervalle d'acquisition EXACT de la fenêtre, jamais celui de tout le quad ni de toute la mosaïque.
 *
 *   node scripts/ctx-seam-images.mjs --only <id>   imprime le bloc `provenance`
 *
 * Un polygone compte s'il a une AIRE commune avec la fenêtre (sommet dans la fenêtre, coin de la fenêtre
 * dans le polygone, ou arêtes qui se croisent).
 */
import { readFileSync, openSync, readSync, closeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

import { MARS_EQUATORIAL_RADIUS_M, readZipEntries } from './ctx-zip.mjs';

/** Les raccords sont en MÈTRES de l'équirectangulaire du quad (x = R·λ, y = R·φ) ; la fenêtre est en degrés. */
const METRES_PER_DEGREE = (MARS_EQUATORIAL_RADIUS_M * Math.PI) / 180;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function zipText(file, entries, suffix) {
  const e = entries.find((x) => x.name.endsWith(suffix));
  if (!e) throw new Error(`${file} : ${suffix} absent`);
  const fd = openSync(file, 'r');
  const buffer = Buffer.alloc(e.compressed);
  readSync(fd, buffer, 0, e.compressed, e.dataStart);
  closeSync(fd);
  return inflateRawSync(buffer);
}

export function readDbf(buffer) {
  const count = buffer.readUInt32LE(4);
  const headerLength = buffer.readUInt16LE(8);
  const recordLength = buffer.readUInt16LE(10);
  const fields = [];
  for (let at = 32; buffer[at] !== 0x0d; at += 32)
    fields.push({
      name: buffer.toString('latin1', at, at + 11).replace(/\0.*/, ''),
      length: buffer[at + 16],
    });
  const records = [];
  for (let i = 0; i < count; i += 1) {
    const base = headerLength + i * recordLength;
    let offset = 1;
    const record = {};
    for (const field of fields) {
      record[field.name] = buffer
        .toString('latin1', base + offset, base + offset + field.length)
        .trim();
      offset += field.length;
    }
    records.push(record);
  }
  return records;
}

/** Les polygones d'un .shp (type 5) : { bbox, rings: [[x, y]...][] }, dans l'ordre des enregistrements. */
export function readPolygons(buffer) {
  if (buffer.readInt32BE(0) !== 9994) throw new Error('pas un shapefile');
  const out = [];
  let at = 100;
  while (at + 8 <= buffer.length) {
    const contentWords = buffer.readInt32BE(at + 4);
    const body = at + 8;
    const type = buffer.readInt32LE(body);
    if (type === 0) {
      out.push(null);
    } else {
      if (type !== 5) throw new Error(`type de forme ${type}, 5 attendu`);
      const bbox = [0, 1, 2, 3].map((k) =>
        buffer.readDoubleLE(body + 4 + 8 * k)
      );
      const parts = buffer.readInt32LE(body + 36);
      const points = buffer.readInt32LE(body + 40);
      const partStart = [];
      for (let k = 0; k < parts; k += 1)
        partStart.push(buffer.readInt32LE(body + 44 + 4 * k));
      const pointsAt = body + 44 + 4 * parts;
      const rings = [];
      for (let k = 0; k < parts; k += 1) {
        const from = partStart[k];
        const to = k + 1 < parts ? partStart[k + 1] : points;
        const ring = [];
        for (let p = from; p < to; p += 1)
          ring.push([
            buffer.readDoubleLE(pointsAt + 16 * p),
            buffer.readDoubleLE(pointsAt + 16 * p + 8),
          ]);
        rings.push(ring);
      }
      out.push({ bbox, rings });
    }
    at = body + contentWords * 2;
  }
  return out;
}

const inRect = (x, y, r) =>
  x >= r.west && x <= r.east && y >= r.south && y <= r.north;

function inPolygon(x, y, rings) {
  let inside = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
        inside = !inside;
    }
  return inside;
}

function segmentsCross(a, b, c, d) {
  const o = (p, q, r) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

/** Le polygone et le rectangle ont-ils une aire commune ? */
export function polygonTouchesRect(polygon, r) {
  if (
    polygon.bbox[0] > r.east ||
    polygon.bbox[2] < r.west ||
    polygon.bbox[1] > r.north ||
    polygon.bbox[3] < r.south
  )
    return false;
  for (const ring of polygon.rings)
    for (const [x, y] of ring) if (inRect(x, y, r)) return true;
  for (const [x, y] of [
    [r.west, r.south],
    [r.west, r.north],
    [r.east, r.south],
    [r.east, r.north],
  ])
    if (inPolygon(x, y, polygon.rings)) return true;
  const edges = [
    [
      [r.west, r.south],
      [r.east, r.south],
    ],
    [
      [r.east, r.south],
      [r.east, r.north],
    ],
    [
      [r.east, r.north],
      [r.west, r.north],
    ],
    [
      [r.west, r.north],
      [r.west, r.south],
    ],
  ];
  for (const ring of polygon.rings)
    for (let i = 1; i < ring.length; i += 1)
      for (const [c, d] of edges)
        if (segmentsCross(ring[i - 1], ring[i], c, d)) return true;
  return false;
}

/** Le bloc de provenance d'une fenêtre : images, instants, incidence, heure locale, échelle native. */
export function seamProvenance(file, quad, window) {
  const entries = readZipEntries(file);
  const records = readDbf(zipText(file, entries, '_SeamMap.dbf'));
  const polygons = readPolygons(zipText(file, entries, '_SeamMap.shp')).map(
    (polygon) =>
      polygon && {
        bbox: polygon.bbox.map((v) => v / METRES_PER_DEGREE),
        rings: polygon.rings.map((ring) =>
          ring.map(([x, y]) => [x / METRES_PER_DEGREE, y / METRES_PER_DEGREE])
        ),
      }
  );
  if (records.length !== polygons.length)
    throw new Error(
      `${quad} : ${records.length} enregistrements, ${polygons.length} polygones`
    );
  const seen = new Map();
  records.forEach((record, i) => {
    const polygon = polygons[i];
    if (!polygon || !polygonTouchesRect(polygon, window)) return;
    // Un même cliché peut être découpé en plusieurs morceaux (suffixe _00, _01 : lacunes de transmission).
    if (!seen.has(record.MOS_IMG))
      seen.set(record.MOS_IMG, {
        id: record.MOS_IMG,
        imageTime: `${record.IMAGE_TIME.slice(0, 19)}Z`,
        incidenceDeg: Number(record.INCIDENCE),
        localTime: Number(record.LOCAL_TIME),
        pixelWidthM: Number(record.PX_WIDTH),
        orbit: Number(record.ORBIT),
        quad: record.MOS_QUAD,
      });
  });
  const images = [...seen.values()].sort((a, b) =>
    a.imageTime.localeCompare(b.imageTime)
  );
  if (images.length === 0)
    throw new Error(`${quad} : aucune image dans la fenêtre`);
  const range = (k) => [
    Math.min(...images.map((i) => i[k])),
    Math.max(...images.map((i) => i[k])),
  ];
  return {
    source:
      'carte des raccords du quad (SeamMap.shp/.dbf), polygones à aire commune avec la fenêtre',
    imageCount: images.length,
    imageStart: images[0].imageTime,
    imageStop: images.at(-1).imageTime,
    incidenceDegRange: range('incidenceDeg'),
    localTimeHoursRange: range('localTime'),
    nativePixelWidthMRange: range('pixelWidthM'),
    images,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const only = process.argv[process.argv.indexOf('--only') + 1];
  const recipe = JSON.parse(
    readFileSync(join(ROOT, 'scripts', 'imagery-tile-targets.json'), 'utf8')
  );
  const target = recipe.targets[only];
  if (!target || target.source.format !== 'murray-ctx-zip')
    throw new Error(`${only} : pas une cible CTX`);
  const file = join(
    ROOT,
    '.cache',
    'imagery-bake',
    target.source.url.split('/').pop()
  );
  console.log(
    JSON.stringify(
      seamProvenance(file, target.source.quad, target.source.window),
      null,
      1
    )
  );
}

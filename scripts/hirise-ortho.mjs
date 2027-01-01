import { Buffer } from 'node:buffer';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

import { fillEnclosedShadows } from './pds-region.mjs';

/**
 * ORTHO-IMAGE HiRISE D'UN SITE D'ATTERRISSAGE (lot 6, 2026-12-30) : 1 m par pixel, publiée par l'USGS (« Analysis Ready Data », CC0) à partir
 * des modèles de terrain de l'université d'Arizona. Un GeoTIFF à tuiles de 512, deflate, prédicteur horizontal, 16 bits par échantillon (dont
 * huit portent l'image, 0 = sans donnée). On ne décompresse que les tuiles que touche la FENÊTRE de la recette.
 *
 * LA GÉOMÉTRIE est lue au GeoTIFF (ModelPixelScale, ModelTiepoint, GeoKeys), jamais recopiée, puis CONFRONTÉE aux emprises que publie
 * l'étiquette PDS3 livrée à côté : un écart de plus de `LABEL_TOLERANCE_PX` pixels est une lecture fausse, pas une tolérance à élargir.
 *   - équirectangulaire : x = R·λ, y = R·φ sur la sphère de 3 396,19 km, donc une grille en degrés. PIÈGE mesuré le 2026-12-30 : sur certaines
 *     images (Spirit, produite par l'USGS), la conversion a gardé des y comptés sur le rayon LOCAL de l'étiquette (`A_AXIS_RADIUS`, 3 395,58 km) :
 *     lue telle quelle, l'image tombe 154 m trop au nord. L'étiquette TRANCHE donc : des deux rayons, celui qui fait retomber les bords sur
 *     les latitudes qu'elle publie ; si aucun n'y parvient, refus ;
 *   - stéréographique polaire (Phoenix, 68° nord) : `polar` est rendu, et `pds-region.sourceCoordinates` fait la projection.
 */

export const MARS_RADIUS_M = 3_396_190;
/** La reprojection de l'USGS arrondit l'emprise à quelques pixels près de celle de l'étiquette. */
export const LABEL_TOLERANCE_PX = 6;
/** Image polaire, penchée : ses extrêmes sont des COINS, que la conversion rogne (Phoenix : 2 à 9 pixels, toujours vers l'intérieur). */
export const POLAR_TOLERANCE_PX = 15;

const TYPE_BYTES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8 };

/** Les balises du PREMIER répertoire (pleine définition) d'un TIFF ou BigTIFF petit-boutiste. */
export function readTiffDirectory(read) {
  const head = read(0, 16);
  if (head.toString('latin1', 0, 2) !== 'II')
    throw new Error('TIFF : petit-boutiste attendu');
  const big = head.readUInt16LE(2) === 43;
  const u64 = (b, at) => Number(b.readBigUInt64LE(at));
  const at = big ? u64(head, 8) : head.readUInt32LE(4);
  const count = big ? u64(read(at, 8), 0) : read(at, 2).readUInt16LE(0);
  const size = big ? 20 : 12;
  const inline = big ? 8 : 4;
  const entries = read(at + (big ? 8 : 2), count * size);
  const tags = new Map();
  for (let i = 0; i < count; i++) {
    const p = i * size;
    const type = entries.readUInt16LE(p + 2);
    const n = big ? u64(entries, p + 4) : entries.readUInt32LE(p + 4);
    const bytes = (TYPE_BYTES[type] ?? 1) * n;
    const field = p + (big ? 12 : 8);
    const raw =
      bytes <= inline
        ? entries.subarray(field, field + bytes)
        : read(big ? u64(entries, field) : entries.readUInt32LE(field), bytes);
    const value =
      type === 2
        ? raw.toString('latin1').replace(/\0+$/, '')
        : Array.from({ length: n }, (_, k) =>
            type === 3
              ? raw.readUInt16LE(k * 2)
              : type === 4
                ? raw.readUInt32LE(k * 4)
                : type === 12
                  ? raw.readDoubleLE(k * 8)
                  : type === 16
                    ? u64(raw, k * 8)
                    : raw[k]
          );
    tags.set(entries.readUInt16LE(p), value);
  }
  return tags;
}

/** Une valeur de l'étiquette PDS3, unité ôtée. */
export function labelNumber(text, key) {
  const match = new RegExp(`^\\s*${key}\\s*=\\s*([-+0-9.eE]+)`, 'm').exec(text);
  if (!match) throw new Error(`étiquette : ${key} absent`);
  return Number(match[1]);
}

/** Longitude et latitude (degrés) d'un point du plan stéréographique polaire NORD, sur la sphère. */
export function polarToGeographic(x, y, radiusM, lon0 = 0) {
  const rho = Math.hypot(x, y);
  const lat = 90 - (2 * Math.atan(rho / (2 * radiusM)) * 180) / Math.PI;
  const lon = (Math.atan2(x, -y) * 180) / Math.PI + lon0;
  return { lat, lon };
}

/** Dégroupe une tuile : deflate, puis prédicteur horizontal (chaque échantillon est l'écart au précédent de sa ligne). */
export function decodeTile(compressed, side) {
  const raw = inflateSync(compressed);
  if (raw.length !== side * side * 2)
    throw new Error(`tuile de ${raw.length} octets`);
  const out = new Uint16Array(side * side);
  for (let y = 0; y < side; y++) {
    let v = 0;
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      v = (v + raw.readUInt16LE(i * 2)) & 0xffff;
      out[i] = v;
    }
  }
  return out;
}

/** Pixels par degré de LATITUDE : le rayon annoncé, ou celui de l'étiquette, selon le bord nord que celle-ci publie. */
export function latitudeScale(label, originY, scaleY) {
  const north = labelNumber(label, 'MAXIMUM_LATITUDE');
  const candidates = [
    MARS_RADIUS_M,
    labelNumber(label, 'A_AXIS_RADIUS') * 1000,
  ].map((radius) => (radius * Math.PI) / 180 / scaleY);
  const miss = (ppd) => Math.abs(originY / scaleY - north * ppd);
  const [best] = candidates.sort((a, b) => miss(a) - miss(b));
  if (miss(best) > LABEL_TOLERANCE_PX)
    throw new Error(
      `bord nord : ${miss(best).toFixed(1)} pixels d'écart à l'étiquette, quel que soit le rayon`
    );
  return best;
}

/** Extrêmes géographiques des pixels valides : le premier et le dernier de chaque ligne suffisent, les bords d'une image sont là. */
export function validExtent(data, width, height, at) {
  const e = { north: -90, south: 90, west: 360, east: -360 };
  for (let y = 0; y < height; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x++)
      if (!Number.isNaN(data[y * width + x])) {
        if (first < 0) first = x;
        last = x;
      }
    if (first < 0) continue;
    for (const x of [first, last]) {
      const { lat, lon } = at(x, y);
      e.north = Math.max(e.north, lat);
      e.south = Math.min(e.south, lat);
      e.west = Math.min(e.west, lon);
      e.east = Math.max(e.east, lon);
    }
  }
  return e;
}

/**
 * Une ombre tout à fait noire vaut 0, le code de « sans donnée » : la carte générale y collait un bout clair, au fond des cratères et sur
 * l'ombre même de Phoenix (lot 48). Mesuré sur dix-sept images : le bord d'une ombre vaut de 2 à 10, celui d'une vraie absence 20 ou plus.
 */
export const SHADOW_RIM_DN = 12;

/**
 * La fenêtre `window` (degrés, longitudes de -180 à 180) au format de `pds-region.resampleTile` : `data` flottant, NaN sans donnée. Les 0
 * de l'image sont « sans donnée » (`CORE_NULL` de l'étiquette).
 */
export function readHiriseWindow(file, labelFile, { window }) {
  const label = readFileSync(labelFile, 'latin1');
  if (labelNumber(label, 'CORE_NULL') !== 0)
    throw new Error('CORE_NULL : 0 attendu');
  const fd = openSync(file, 'r');
  const read = (at, length) => {
    const buffer = Buffer.alloc(length);
    readSync(fd, buffer, 0, length, at);
    return buffer;
  };
  try {
    const tags = readTiffDirectory(read);
    const need = (tag, expected) => {
      if (tags.get(tag)?.[0] !== expected)
        throw new Error(
          `balise ${tag} = ${tags.get(tag)}, attendu ${expected}`
        );
    };
    need(258, 16); // bits par échantillon
    need(259, 8); // deflate
    need(277, 1); // une bande
    need(317, 2); // prédicteur horizontal
    const [width] = tags.get(256);
    const [height] = tags.get(257);
    const [side] = tags.get(322);
    need(323, side);
    const [scaleX, scaleY] = tags.get(33550);
    if (Math.abs(scaleX - scaleY) > 1e-9) throw new Error('pixel non carré');
    const [, , , originX, originY] = tags.get(33922);
    const projection = /MAP_PROJECTION_TYPE\s*=\s*"([^"]+)"/.exec(label)?.[1];
    const polar = projection === 'POLAR STEREOGRAPHIC';
    if (!polar && projection !== 'EQUIRECTANGULAR')
      throw new Error(`projection ${projection} non prévue`);
    const ppdLon = (MARS_RADIUS_M * Math.PI) / 180 / scaleX;
    const ppd = polar ? ppdLon : latitudeScale(label, originY, scaleY);

    const pixelOf = (lat, lon) => {
      if (!polar)
        return {
          x: lon * ppdLon - originX / scaleX - 0.5,
          y: originY / scaleY - lat * ppd - 0.5,
        };
      const rho =
        2 * MARS_RADIUS_M * Math.tan(Math.PI / 4 - (lat * Math.PI) / 360);
      const a = (lon * Math.PI) / 180;
      return {
        x: (rho * Math.sin(a) - originX) / scaleX - 0.5,
        y: (originY + rho * Math.cos(a)) / scaleY - 0.5,
      };
    };

    // Les pixels que touche la fenêtre : ses bords échantillonnés, une projection polaire les courbe.
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= 32; i++)
      for (let j = 0; j <= 32; j++) {
        const p = pixelOf(
          window.south + ((window.north - window.south) * i) / 32,
          window.west + ((window.east - window.west) * j) / 32
        );
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y);
        y1 = Math.max(y1, p.y);
      }
    const col0 = Math.max(0, Math.floor(x0) - 2);
    const row0 = Math.max(0, Math.floor(y0) - 2);
    const col1 = Math.min(width - 1, Math.ceil(x1) + 2);
    const row1 = Math.min(height - 1, Math.ceil(y1) + 2);
    if (col1 <= col0 || row1 <= row0)
      throw new Error('fenêtre hors de l’image');

    const outWidth = col1 - col0 + 1;
    const outHeight = row1 - row0 + 1;
    const data = new Float32Array(outWidth * outHeight).fill(NaN);
    const offsets = tags.get(324);
    const counts = tags.get(325);
    const across = Math.ceil(width / side);
    for (let ty = Math.floor(row0 / side); ty <= Math.floor(row1 / side); ty++)
      for (
        let tx = Math.floor(col0 / side);
        tx <= Math.floor(col1 / side);
        tx++
      ) {
        const n = ty * across + tx;
        if (!counts[n]) continue;
        const tile = decodeTile(read(offsets[n], counts[n]), side);
        for (let y = 0; y < side; y++) {
          const row = ty * side + y - row0;
          if (row < 0 || row >= outHeight) continue;
          for (let x = 0; x < side; x++) {
            const col = tx * side + x - col0;
            if (col < 0 || col >= outWidth) continue;
            const v = tile[y * side + x];
            if (v !== 0) data[row * outWidth + col] = v;
          }
        }
      }

    // L'emprise calculée contre celle que publie l'étiquette, en pixels. Équirectangulaire : les bords du produit. Polaire : l'image est
    // penchée dans son cadre, l'étiquette publie les extrêmes des pixels VALIDES, donc on compare les mêmes.
    const signed = (lon) => (lon > 180 ? lon - 360 : lon);
    const bounds = polar
      ? validExtent(data, outWidth, outHeight, (x, y) =>
          polarToGeographic(
            originX + (col0 + x + 0.5) * scaleX,
            originY - (row0 + y + 0.5) * scaleY,
            MARS_RADIUS_M
          )
        )
      : {
          north: originY / (ppd * scaleY),
          south: (originY - height * scaleY) / (ppd * scaleY),
          west: originX / (ppdLon * scaleX),
          east: (originX + width * scaleX) / (ppdLon * scaleX),
        };
    const deviations = {};
    for (const [key, value] of [
      ['MAXIMUM_LATITUDE', bounds.north],
      ['MINIMUM_LATITUDE', bounds.south],
      ['EASTERNMOST_LONGITUDE', bounds.east],
      ['WESTERNMOST_LONGITUDE', bounds.west],
    ]) {
      deviations[key] = signed(value) - signed(labelNumber(label, key));
      if (
        Math.abs(deviations[key]) * ppd >
        (polar ? POLAR_TOLERANCE_PX : LABEL_TOLERANCE_PX)
      )
        throw new Error(
          `${key} : ${(deviations[key] * ppd).toFixed(1)} pixels d'écart à l'étiquette`
        );
    }

    fillEnclosedShadows(data, outWidth, SHADOW_RIM_DN);
    return {
      width: outWidth,
      height: outHeight,
      productWidth: width,
      productHeight: height,
      radiusKm: MARS_RADIUS_M / 1000,
      pixelsPerDegree: ppd,
      pixelsPerDegreeLon: ppdLon,
      latTop: polar ? window.north : (originY / scaleY - row0 - 0.5) / ppd,
      lonWest: polar ? window.west : (originX / scaleX + col0 + 0.5) / ppdLon,
      ...(polar
        ? {
            window,
            polar: {
              radiusM: MARS_RADIUS_M,
              scale: 1,
              pole: 1,
              lon0: 0,
              originX: originX + (col0 + 0.5) * scaleX,
              originY: originY - (row0 + 0.5) * scaleY,
              scaleM: scaleX,
            },
          }
        : {}),
      data,
      deviations,
      label: {
        productId: /PRODUCT_ID\s*=\s*"([^"]+)"/.exec(label)[1],
        version: /PRODUCT_VERSION_ID\s*=\s*"([^"]+)"/.exec(label)[1],
        created: null,
        standardParallel: polar ? 90 : 0,
        centerLongitude: 0,
      },
    };
  } finally {
    closeSync(fd);
  }
}

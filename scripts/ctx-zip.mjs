import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  openSync,
  readSync,
  closeSync,
  statSync,
} from 'node:fs';
import { createInflateRaw } from 'node:zlib';

/**
 * MOSAIQUE CTX DU MURRAY LAB (GAL-REGIONAL-EXPLORATION-001) : un quad de 4 x 4 degrés est un ZIP
 * (méthode 8, deflate) dont l'entrée `*_Mosaic.tif` est un GeoTIFF NON compressé, 8 bits, UNE
 * ligne par bande (strip). On n'extrait jamais les 2,25 Go : le flux deflate se lit une fois, de
 * son début, et ne GARDE que les lignes et colonnes de la fenêtre demandée, puis s'arrête à la
 * dernière ligne utile. Lecture de la géométrie dans le GeoTIFF lui-même (ModelPixelScale,
 * ModelTiepoint, GeoKeys), confrontée au nom du quad : jamais une valeur recopiée.
 *
 * Géométrie publiée (ReadMe du quad, lu le 2026-12-04) : « Equidistant Cylindrical, centre 0°,
 * latitude PLANÉTOCENTRIQUE, rayon équatorial 3 396 190 m », x = R·λ et y = R·φ, donc la grille de
 * pixels est EN DEGRÉS, comme la matrice 2 x 1 du moteur : aucune reprojection, seulement un
 * rééchantillonnage. Le pixel est une AIRE (`GTRasterTypeGeoKey` = 1) : le point d'amarrage est le
 * coin nord-ouest du premier pixel.
 */

/** Pixels lus au-delà de la fenêtre demandée (cf. `readCtxWindow`). */
export const MARGIN_PX = 3;

/** Rayon équatorial de la sphère de l'équirectangulaire (mètres), lu au GeoTIFF ET confronté ici. */
export const MARS_EQUATORIAL_RADIUS_M = 3_396_190;

/** Les entrées d'un ZIP lu par son répertoire central (sans ZIP64 : un quad pèse moins de 4 Gio). */
export function readZipEntries(file) {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    const tailLength = Math.min(size, 131_072);
    const tail = Buffer.alloc(tailLength);
    readSync(fd, tail, 0, tailLength, size - tailLength);
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new Error(`${file} : fin de ZIP introuvable`);
    const count = tail.readUInt16LE(eocd + 10);
    const centralSize = tail.readUInt32LE(eocd + 12);
    const centralOffset = tail.readUInt32LE(eocd + 16);
    if (count === 0xffff || centralOffset === 0xffffffff)
      throw new Error(`${file} : ZIP64, non pris en charge`);
    const central = Buffer.alloc(centralSize);
    readSync(fd, central, 0, centralSize, centralOffset);
    const entries = [];
    let at = 0;
    for (let k = 0; k < count; k += 1) {
      if (central.readUInt32LE(at) !== 0x02014b50)
        throw new Error(`${file} : répertoire central corrompu`);
      const method = central.readUInt16LE(at + 10);
      const compressed = central.readUInt32LE(at + 20);
      const uncompressed = central.readUInt32LE(at + 24);
      const nameLength = central.readUInt16LE(at + 28);
      const extraLength = central.readUInt16LE(at + 30);
      const commentLength = central.readUInt16LE(at + 32);
      const offset = central.readUInt32LE(at + 42);
      const name = central.toString('utf8', at + 46, at + 46 + nameLength);
      entries.push({ name, method, compressed, uncompressed, offset });
      at += 46 + nameLength + extraLength + commentLength;
    }
    // Début des DONNÉES de chaque entrée : l'en-tête local a sa propre longueur de nom et d'extra.
    for (const entry of entries) {
      const local = Buffer.alloc(30);
      readSync(fd, local, 0, 30, entry.offset);
      if (local.readUInt32LE(0) !== 0x04034b50)
        throw new Error(`${file} : en-tête local de ${entry.name} corrompu`);
      entry.dataStart =
        entry.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
    }
    return entries;
  } finally {
    closeSync(fd);
  }
}

const TYPE_BYTES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8 };

/** Les balises de l'IFD placé à `ifdOffset` d'un tampon qui commence au début du TIFF. */
export function parseTiffTags(buffer, ifdOffset) {
  if (buffer.readUInt16LE(0) !== 0x4949 || buffer.readUInt16LE(2) !== 42)
    throw new Error('pas un TIFF petit-boutiste classique');
  const count = buffer.readUInt16LE(ifdOffset);
  const tags = new Map();
  for (let k = 0; k < count; k += 1) {
    const at = ifdOffset + 2 + 12 * k;
    const tag = buffer.readUInt16LE(at);
    const type = buffer.readUInt16LE(at + 2);
    const n = buffer.readUInt32LE(at + 4);
    const width = TYPE_BYTES[type];
    if (!width) continue;
    const dataAt = width * n <= 4 ? at + 8 : buffer.readUInt32LE(at + 8);
    if (dataAt + width * n > buffer.length)
      throw new Error(`balise ${tag} hors du tampon lu`);
    const values = [];
    for (let i = 0; i < n; i += 1) {
      const p = dataAt + i * width;
      if (type === 1) values.push(buffer.readUInt8(p));
      else if (type === 2) values.push(buffer[p]);
      else if (type === 3) values.push(buffer.readUInt16LE(p));
      else if (type === 4) values.push(buffer.readUInt32LE(p));
      else if (type === 12) values.push(buffer.readDoubleLE(p));
      else if (type === 11) values.push(buffer.readFloatLE(p));
    }
    tags.set(tag, type === 2 ? Buffer.from(values).toString('latin1') : values);
  }
  return tags;
}

/**
 * La géométrie d'un quad, déduite des balises et CONFRONTÉE au nom du quad (`E076_N16` : coin
 * sud-ouest 76°E, 16°N, côté 4°) : un écart de plus d'un pixel est une lecture fausse.
 */
export function ctxQuadGeometry(tags, quad) {
  const width = tags.get(256)[0];
  const height = tags.get(257)[0];
  if (
    tags.get(258)[0] !== 8 ||
    tags.get(259)[0] !== 1 ||
    tags.get(277)[0] !== 1
  )
    throw new Error('attendu : 8 bits, sans compression, une bande');
  if ((tags.get(278) ?? [height])[0] !== 1)
    throw new Error('attendu : une ligne par bande (strip)');
  const scale = tags.get(33550);
  if (Math.abs(scale[0] - scale[1]) > 1e-9) throw new Error('pixel non carré');
  const tie = tags.get(33922);
  if (tie[0] !== 0 || tie[1] !== 0) throw new Error('amarrage hors du pixel 0');
  const geoDoubles = tags.get(34736);
  const radius = geoDoubles[5];
  if (radius !== MARS_EQUATORIAL_RADIUS_M)
    throw new Error(`rayon ${radius}, attendu ${MARS_EQUATORIAL_RADIUS_M}`);
  const metresPerDegree = (radius * Math.PI) / 180;
  const pixelsPerDegree = metresPerDegree / scale[0];
  // Coin NORD-OUEST du pixel (0, 0) : le pixel est une aire.
  const westEdge = tie[3] / metresPerDegree;
  const northEdge = tie[4] / metresPerDegree;
  const match = /^E(-?\d+)_N(-?\d+)$/.exec(quad);
  if (!match) throw new Error(`quad mal nommé : ${quad}`);
  const quadWest = Number(match[1]);
  const quadSouth = Number(match[2]);
  const onePixel = 1 / pixelsPerDegree;
  const deviations = {
    west: westEdge - quadWest,
    north: northEdge - (quadSouth + 4),
    east: westEdge + width / pixelsPerDegree - (quadWest + 4),
    south: northEdge - height / pixelsPerDegree - quadSouth,
  };
  for (const [side, d] of Object.entries(deviations))
    if (Math.abs(d) > onePixel)
      throw new Error(`quad ${quad} : bord ${side} écarté de ${d}° du nom`);
  return {
    width,
    height,
    pixelsPerDegree,
    scaleMetres: scale[0],
    westEdge,
    northEdge,
    radius,
    noData: Number(String(tags.get(42113) ?? '0').replace(/\0/g, '')),
    stripOffsets: tags.get(273),
    deviations,
  };
}

/** SHA-256 d'un fichier, lu en flux. */
export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * Lit la FENÊTRE d'un quad : `window` = { west, east, south, north } en degrés. Rend une source
 * au format de `pds-region.resampleTile` (`data` flottant, NaN pour « sans donnée », le centre du
 * pixel (0, 0) à (`lonWest`, `latTop`)) plus la géométrie et les octets lus.
 *
 * Les lignes et colonnes gardées sont celles dont le CENTRE tombe dans la fenêtre, plus `MARGIN_PX`
 * pixels de chaque côté (bornés au quad) pour que la rangée de tuiles du bord ne soit pas omise.
 * Une fenêtre hors du quad est refusée.
 */
export async function readCtxWindow(file, { quad, window, stride = 1 }) {
  const entries = readZipEntries(file);
  const tif = entries.find((e) => e.name.endsWith(`${quad}_Mosaic.tif`));
  if (!tif) throw new Error(`${file} : pas de mosaïque ${quad}`);
  if (tif.method !== 8) throw new Error('attendu : deflate');

  let geometry = null;
  let head = Buffer.alloc(0);
  let first = 0;
  let last = 0;
  let column0 = 0;
  let width = 0;
  let output = null;
  let produced = 0; // octets décompressés vus
  let rowBytes = 0;
  let outWidth = 0;
  let outRows = 0;

  await new Promise((resolve, reject) => {
    const source = createReadStream(file, {
      start: tif.dataStart,
      end: tif.dataStart + tif.compressed - 1,
    });
    const inflate = createInflateRaw();
    let finished = false;
    const finish = (error) => {
      if (finished) return;
      finished = true;
      source.destroy();
      inflate.destroy();
      if (error) reject(error);
      else resolve();
    };
    source.on('error', finish);
    inflate.on('error', finish);
    inflate.on('data', (chunk) => {
      try {
        let chunkStart = produced;
        produced += chunk.length;
        if (!geometry) {
          head = Buffer.concat([head, chunk]);
          if (head.length < 8) return;
          // L'IFD d'en-tête est à l'octet 8 (le pointeur de l'octet 4 vise sa copie finale) ; ses
          // balises renvoient jusqu'à ~285 Ko plus loin : on réessaie à chaque bloc jusqu'à y être.
          let tags = null;
          try {
            tags = parseTiffTags(head, 8);
          } catch (error) {
            if (head.length > 4_000_000) throw error;
          }
          if (!tags) return;
          geometry = ctxQuadGeometry(tags, quad);
          rowBytes = geometry.width;
          const { pixelsPerDegree, westEdge, northEdge } = geometry;
          // Lignes et colonnes dont le centre est dans la fenêtre.
          // Une marge de MARGIN_PX pixels au-delà de la fenêtre (bornée au quad) : sans elle, le premier
          // échantillon d'une tuile alignée sur le bord de la fenêtre tombe un demi-pixel avant le premier
          // centre de pixel lu, et toute la rangée de tuiles du bord serait omise.
          first =
            Math.ceil((northEdge - window.north) * pixelsPerDegree - 0.5) -
            MARGIN_PX;
          last =
            Math.floor((northEdge - window.south) * pixelsPerDegree - 0.5) +
            MARGIN_PX;
          column0 =
            Math.ceil((window.west - westEdge) * pixelsPerDegree - 0.5) -
            MARGIN_PX;
          const column1 =
            Math.floor((window.east - westEdge) * pixelsPerDegree - 0.5) +
            MARGIN_PX;
          first = Math.max(first, 0);
          column0 = Math.max(column0, 0);
          last = Math.min(last, geometry.height - 1);
          width = Math.min(column1, geometry.width - 1) - column0 + 1;
          if (last < first || width <= 0)
            throw new Error(`fenêtre hors du quad ${quad}`);
          if (
            (window.north - window.south) * pixelsPerDegree >
            geometry.height + 1
          )
            throw new Error('fenêtre plus haute que le quad');
          outWidth = Math.ceil(width / stride);
          outRows = Math.ceil((last - first + 1) / stride);
          output = new Uint8Array(outWidth * outRows);
          // Rejoue l'en-tête déjà reçu, puis le flux continue.
          const replay = head;
          head = Buffer.alloc(0);
          chunkStart = 0;
          consume(replay, chunkStart);
          return;
        }
        consume(chunk, chunkStart);
      } catch (error) {
        finish(error);
      }
    });
    function consume(chunk, chunkStart) {
      const strips = geometry.stripOffsets;
      // Tampon par ligne : les lignes sont contiguës mais un bloc peut couper une ligne.
      let at = 0;
      while (at < chunk.length) {
        const absolute = chunkStart + at;
        // Ligne contenant `absolute`, par la table des décalages (croissante, lignes contiguës).
        const row = Math.floor((absolute - strips[0]) / rowBytes);
        if (absolute < strips[0]) {
          at += Math.min(chunk.length - at, strips[0] - absolute);
          continue;
        }
        if (row > last) {
          finish();
          return;
        }
        const rowStart = strips[row];
        const inRow = absolute - rowStart;
        const take = Math.min(chunk.length - at, rowBytes - inRow);
        if (row >= first && (row - first) % stride === 0) {
          // Intersection [inRow, inRow + take) avec les colonnes [column0, column0 + width).
          const from = Math.max(inRow, column0);
          const to = Math.min(inRow + take, column0 + width);
          const base = ((row - first) / stride) * outWidth;
          if (stride === 1) {
            if (to > from)
              output.set(
                chunk.subarray(at + (from - inRow), at + (to - inRow)),
                base + (from - column0)
              );
          } else {
            // Aperçu : un échantillon sur `stride` (sans moyenne : un repère de choix, jamais une tuile).
            for (let c = from; c < to; c += 1)
              if ((c - column0) % stride === 0)
                output[base + (c - column0) / stride] = chunk[at + (c - inRow)];
          }
        }
        at += take;
      }
    }
    inflate.on('end', () => finish());
    source.pipe(inflate);
  });

  if (!geometry || !output) throw new Error('flux épuisé avant la fenêtre');
  const { pixelsPerDegree, westEdge, northEdge, noData } = geometry;
  const rows = outRows;
  const data = new Float32Array(output.length);
  let valid = 0;
  for (let k = 0; k < output.length; k += 1) {
    if (output[k] === noData) data[k] = Number.NaN;
    else {
      data[k] = output[k];
      valid += 1;
    }
  }
  return {
    width: outWidth,
    height: rows,
    stride,
    pixelsPerDegree: pixelsPerDegree / stride,
    pixelsPerDegreeLon: pixelsPerDegree / stride,
    // Centre du pixel (0, 0) de la fenêtre.
    lonWest: westEdge + (column0 + 0.5) / pixelsPerDegree,
    latTop: northEdge - (first + 0.5) / pixelsPerDegree,
    radiusKm: geometry.radius / 1000,
    data,
    validSamples: valid,
    nullSamples: output.length - valid,
    geometry,
    firstRow: first,
    firstColumn: column0,
  };
}

/* global Buffer */
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import sharp from 'sharp';

import { readTiffTags } from './geotiff-grid.mjs';
import { normalizeLongitude } from './pds-region.mjs';

/**
 * UNE IMAGE PLACÉE EN 8 BITS, UN CANAL (lot 21) : les ortho-images de MESSENGER servies par Mercury Trek (GeoTIFF en DEGRÉS, comprimé) et
 * la mosaïque radar de Titan de l'USGS (GeoTIFF en MÈTRES sur une sphère, non comprimé, 1 Go : seule la fenêtre demandée est lue).
 *
 * La place est lue dans les balises, jamais recopiée dans la recette ; toute autre projection, tout autre type est refusé. La valeur « sans
 * donnée » du fichier (0 pour les deux familles) devient NaN. `stretch` : voir `isis-ortho.mjs`, même droite, même raison.
 */
const TAG = {
  width: 256,
  height: 257,
  bits: 258,
  compression: 259,
  stripOffsets: 273,
  samples: 277,
  rowsPerStrip: 278,
  scale: 33550,
  tiepoint: 33922,
  keys: 34735,
  doubles: 34736,
  noData: 42113,
};
const HEAD_BYTES = 1 << 20;

function geoKey(tags, id) {
  const keys = tags.get(TAG.keys) ?? [];
  for (let k = 4; k + 3 < keys.length; k += 4)
    if (keys[k] === id)
      return keys[k + 1] === 0
        ? keys[k + 3]
        : keys[k + 1] === TAG.doubles
          ? tags.get(TAG.doubles)[keys[k + 3]]
          : null;
  return null;
}

/** La grille d'un GeoTIFF 8 bits : bord ouest et nord EXTÉRIEURS en degrés, pas, sphère. */
export function byteOrthoGrid(tags, source) {
  const refuse = (why) => {
    throw new Error(`${source} : ${why}`);
  };
  if ((tags.get(TAG.bits) ?? [])[0] !== 8 || tags.get(TAG.bits).length !== 1)
    refuse('attendu un seul canal de 8 bits');
  if (geoKey(tags, 1025) !== 1) refuse('registre autre que « cellule »');
  const [sx, sy] = tags.get(TAG.scale) ?? [];
  const [i, j, , x, y] = tags.get(TAG.tiepoint) ?? [];
  if (!(sx > 0) || Math.abs(sx / sy - 1) > 1e-9 || i !== 0 || j !== 0)
    refuse('point d’attache ou pas inattendus');
  const radiusM = geoKey(tags, 2057);
  if (!(radiusM > 0) || radiusM !== geoKey(tags, 2058))
    refuse('attendu une sphère');
  const model = geoKey(tags, 1024);
  if (model !== 1 && model !== 2) refuse('modèle inconnu');
  if (
    model === 1 &&
    (geoKey(tags, 3075) !== 17 ||
      (geoKey(tags, 3078) ?? 0) !== 0 ||
      (geoKey(tags, 3089) ?? 0) !== 0)
  )
    refuse('projection autre qu’équirectangulaire, vraie à l’équateur');
  const unitsPerDegree = model === 1 ? (radiusM * Math.PI) / 180 : 1;
  const centerLongitude = model === 1 ? (geoKey(tags, 3088) ?? 0) : 0;
  return {
    width: tags.get(TAG.width)[0],
    height: tags.get(TAG.height)[0],
    pixelsPerDegree: unitsPerDegree / sx,
    westDeg: centerLongitude + x / unitsPerDegree,
    northDeg: y / unitsPerDegree,
    radiusKm: radiusM / 1000,
    centerLongitude,
    noData: Number.parseFloat(tags.get(TAG.noData) ?? '0'),
  };
}

/** Les lignes `row0` à `row1` d'un fichier NON comprimé, sans lire le reste. */
function readPlainRows(fd, tags, width, row0, row1) {
  const perStrip = (tags.get(TAG.rowsPerStrip) ?? [1])[0];
  const offsets = tags.get(TAG.stripOffsets);
  const out = Buffer.allocUnsafe((row1 - row0 + 1) * width);
  for (let row = row0; row <= row1; row += 1)
    readSync(
      fd,
      out,
      (row - row0) * width,
      width,
      offsets[Math.floor(row / perStrip)] + (row % perStrip) * width
    );
  return out;
}

export async function readByteOrtho(file, { window, stretch } = {}) {
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(HEAD_BYTES);
    readSync(fd, head, 0, HEAD_BYTES, 0);
    let tags;
    try {
      tags = readTiffTags(head);
    } catch {
      // Un petit fichier comprimé range ses balises à la fin : il se lit en entier.
      tags = readTiffTags(readFileSync(file));
    }
    const grid = byteOrthoGrid(tags, file);
    const { width, height, pixelsPerDegree } = grid;
    const latTop = grid.northDeg - 0.5 / pixelsPerDegree;
    const start = normalizeLongitude(grid.westDeg + 0.5 / pixelsPerDegree);
    // La fenêtre est en longitudes de la matrice (−180 à 180) ; l'image peut commencer à 0° et aller jusqu'à 360°.
    const turn = window && window.east < start ? 360 : 0;
    const col0 = window
      ? Math.max(0, Math.ceil((window.west + turn - start) * pixelsPerDegree))
      : 0;
    const col1 = window
      ? Math.min(
          width - 1,
          Math.floor((window.east + turn - start) * pixelsPerDegree)
        )
      : width - 1;
    const row0 = window
      ? Math.max(0, Math.ceil((latTop - window.north) * pixelsPerDegree))
      : 0;
    const row1 = window
      ? Math.min(
          height - 1,
          Math.floor((latTop - window.south) * pixelsPerDegree)
        )
      : height - 1;
    if (row1 < row0 || col1 < col0) throw new Error('fenêtre hors du produit');
    const plain = (tags.get(TAG.compression) ?? [1])[0] === 1;
    const rows = plain
      ? readPlainRows(fd, tags, width, row0, row1)
      : await sharp(file, { limitInputPixels: false })
          .extract({
            left: 0,
            top: row0,
            width,
            height: row1 - row0 + 1,
          })
          .extractChannel(0)
          .raw()
          .toBuffer();
    const outWidth = col1 - col0 + 1;
    const outHeight = row1 - row0 + 1;
    const data = new Float32Array(outWidth * outHeight);
    for (let y = 0; y < outHeight; y += 1)
      for (let x = 0; x < outWidth; x += 1) {
        const v = rows[y * width + col0 + x];
        data[y * outWidth + x] =
          v === grid.noData
            ? NaN
            : stretch
              ? Math.max(1, stretch.offset + stretch.slope * v)
              : v;
      }
    return {
      width: outWidth,
      height: outHeight,
      productWidth: width,
      productHeight: height,
      radiusKm: grid.radiusKm,
      pixelsPerDegree,
      pixelsPerDegreeLon: pixelsPerDegree,
      latTop: latTop - row0 / pixelsPerDegree,
      lonWest: normalizeLongitude(start + col0 / pixelsPerDegree),
      data,
      deviations: {},
      sampleFormat: 'GeoTIFF 8 bits',
      standardParallel: 0,
      centerLongitude: grid.centerLongitude,
    };
  } finally {
    closeSync(fd);
  }
}

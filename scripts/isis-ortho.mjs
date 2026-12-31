import { readFileSync } from 'node:fs';
import sharp from 'sharp';

import { normalizeLongitude } from './pds-region.mjs';

/**
 * MOSAÏQUE CONTRÔLÉE DE L'USGS (lot 19, Europe vue par Galileo) : un GeoTIFF flottant (I/F, comprimé LZW) et son étiquette ISIS.
 *
 * La géométrie est lue à l'étiquette (équirectangulaire, sphère, coin nord-ouest en mètres, longitude centrale), puis CONFRONTÉE aux emprises
 * que la même étiquette publie : plus de deux pixels d'écart est une lecture fausse. « Sans donnée » vaut 0 ou un nombre négatif immense
 * selon que l'on lit la balise du fichier ou le cube d'origine : les deux deviennent NaN.
 *
 * `stretch` : les images prises Soleil bas vont du noir au blanc autour d'une moyenne sombre ; un simple gain qui les met au ton de la carte
 * générale brûlerait leurs crêtes. Niveau = offset + slope x valeur, une droite déclarée par la recette et recopiée au manifeste.
 */
export async function readIsisOrtho(file, labelFile, { window, stretch } = {}) {
  const text = readFileSync(labelFile, 'utf8');
  const word = (key) => {
    const match = new RegExp(`^\\s*${key}\\s*=\\s*(\\S+)`, 'm').exec(text);
    if (!match) throw new Error(`${labelFile} : ${key} absent`);
    return match[1];
  };
  const number = (key) => Number(word(key));
  if (
    word('ProjectionName') !== 'Equirectangular' ||
    word('LatitudeType') !== 'Planetocentric' ||
    word('LongitudeDirection') !== 'PositiveEast' ||
    number('EquatorialRadius') !== number('PolarRadius') ||
    number('CenterLatitude') !== 0
  )
    throw new Error(`${labelFile} : projection non prévue`);
  const width = number('Samples');
  const height = number('Lines');
  const radiusM = number('EquatorialRadius');
  const pixelsPerDegree = (radiusM * Math.PI) / 180 / number('PixelResolution');
  const centerLongitude = number('CenterLongitude');
  const scale = number('PixelResolution');
  // Bords EXTÉRIEURS de l'image, puis centre du premier pixel.
  const west =
    centerLongitude + number('UpperLeftCornerX') / scale / pixelsPerDegree;
  const north = number('UpperLeftCornerY') / scale / pixelsPerDegree;
  const deviations = {
    MaximumLatitude: north - number('MaximumLatitude'),
    MinimumLatitude:
      north - height / pixelsPerDegree - number('MinimumLatitude'),
    MinimumLongitude: west - number('MinimumLongitude'),
    MaximumLongitude:
      west + width / pixelsPerDegree - number('MaximumLongitude'),
  };
  for (const [key, off] of Object.entries(deviations))
    if (Math.abs(off) * pixelsPerDegree > 2)
      throw new Error(
        `${labelFile} : ${key}, ${(off * pixelsPerDegree).toFixed(1)} pixels d'écart`
      );
  const { data: raw, info } = await sharp(file, { limitInputPixels: false })
    .extractChannel(0)
    .raw({ depth: 'float' })
    .toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height)
    throw new Error(
      `${file} : ${info.width} x ${info.height}, l'étiquette dit ${width} x ${height}`
    );
  const full = new Float32Array(raw.buffer, raw.byteOffset, width * height);
  const latTop = north - 0.5 / pixelsPerDegree;
  const lonWest = west + 0.5 / pixelsPerDegree;
  // La fenêtre est en longitudes de la matrice (-180 à 180), l'image en longitudes Est de 0 à 360.
  const at = window ?? null;
  const turn = at && at.west < normalizeLongitude(lonWest) - 180 ? 360 : 0;
  const start = normalizeLongitude(lonWest);
  const col0 = at
    ? Math.max(0, Math.ceil((at.west + turn - start) * pixelsPerDegree))
    : 0;
  const col1 = at
    ? Math.min(
        width - 1,
        Math.floor((at.east + turn - start) * pixelsPerDegree)
      )
    : width - 1;
  const row0 = at
    ? Math.max(0, Math.ceil((latTop - at.north) * pixelsPerDegree))
    : 0;
  const row1 = at
    ? Math.min(height - 1, Math.floor((latTop - at.south) * pixelsPerDegree))
    : height - 1;
  if (row1 < row0 || col1 < col0) throw new Error('fenêtre hors du produit');
  const outWidth = col1 - col0 + 1;
  const outHeight = row1 - row0 + 1;
  const data = new Float32Array(outWidth * outHeight);
  for (let y = 0; y < outHeight; y += 1)
    for (let x = 0; x < outWidth; x += 1) {
      const v = full[(row0 + y) * width + col0 + x];
      data[y * outWidth + x] =
        v > -1e30 && v !== 0
          ? stretch
            ? Math.max(1, stretch.offset + stretch.slope * v)
            : v
          : NaN;
    }
  return {
    width: outWidth,
    height: outHeight,
    productWidth: width,
    productHeight: height,
    radiusKm: radiusM / 1000,
    pixelsPerDegree,
    pixelsPerDegreeLon: pixelsPerDegree,
    latTop: latTop - row0 / pixelsPerDegree,
    lonWest: normalizeLongitude(start + col0 / pixelsPerDegree),
    data,
    deviations,
    sampleFormat: 'GeoTIFF flottant 32 bits (USGS, I/F)',
    standardParallel: 0,
    centerLongitude,
  };
}

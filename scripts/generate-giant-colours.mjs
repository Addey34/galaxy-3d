/* global Buffer, console, process */
/**
 * LES GÉANTES EN COULEUR NATURELLE : `pnpm giants:colours` (`--refresh` : retélécharge ; `jupiter-2025a …` : seulement ces
 * observations).
 *
 * Pourquoi : le composite couleur que publie le programme OPAL étire chaque filtre séparément. Neptune y est verte et
 * une moitié d'Uranus rose. Ce script repart des cartes CALIBRÉES du même programme (une par filtre, FITS, CC BY 4.0) et
 * rend la couleur qu'un œil verrait. `scripts/import-textures.mjs` lit ensuite sa sortie.
 *
 * La conversion, sans aucun réglage :
 *  1. valeur du FITS × facteur du README = I/F normal, le limbe étant déjà corrigé par la loi de Minnaert (exposant k du
 *     même README) ; un disque de Minnaert a pour albédo géométrique I/F × 2 / (2k + 1) : c'est ce que porte la carte ;
 *  2. entre les trois filtres, le spectre du disque entier mesuré par Karkoschka en 1995 (PDS, gbat_0001) donne la forme :
 *     albédo(longueur d'onde) = spectre × rapport Hubble/spectre, interpolé entre les filtres, constant au-delà ;
 *  3. ce spectre, sous la lumière du jour (6504 K), passe par les fonctions colorimétriques CIE 1931 (ajustement de Wyman,
 *     Sloan et Shirley 2013), puis en sRVB. La luminance linéaire de la carte est donc l'albédo géométrique local.
 *
 * Témoin : l'albédo moyen de chaque filtre doit retomber à moins de 25 % du spectre de 1995, mesuré par un autre
 * instrument ; un facteur d'échelle ou un filtre mal lu échoue ici.
 *
 * Uranus et Neptune, au bord de ce que Hubble a vu : l'image des trois filtres ne se superpose plus : un pixel dont le rapport de couleurs
 * s'écarte de la médiane de sa latitude est une frange, écrit noir (non observé) ; l'importeur le complète.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { fetchPatiently } from './lib/patient-fetch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = resolve(ROOT, '.cache/giant-colours');
const OPAL = 'https://archive.stsci.edu/missions/hlsp/opal';
const SPECTRUM =
  'https://pds-atmospheres.nmsu.edu/PDS/data/gbat_0001/data/1995low.tab';

const VISIBLE = [
  ['395n', 395],
  ['502n', 502],
  ['631n', 631],
];
const PALE = [
  ['467m', 467],
  ['547m', 547],
  ['657n', 657],
];
/** Colonne du spectre de 1995, filtres, et pour chaque observation son cycle OPAL et la version de son README. */
const GIANTS = {
  jupiter: {
    column: 3,
    filters: VISIBLE,
    maps: { '2015a': [22, 2], '2020a': [27, 2], '2025a': [32, 1] },
  },
  saturn: {
    column: 4,
    filters: VISIBLE,
    maps: {
      '2018a': [25, 2],
      '2022a': [29, 1],
      '2025a': [32, 1],
      '2026a': [33, 1],
    },
  },
  uranus: {
    column: 5,
    filters: PALE,
    maps: { '2015a': [23, 3], '2020a': [28, 3], '2026a': [34, 1] },
  },
  neptune: {
    column: 6,
    filters: PALE,
    maps: { '2015a': [22, 2], '2018a': [25, 2], '2026a': [33, 1] },
  },
};
/** Écart admis entre l'albédo de Hubble et celui de 1995. */
const WITNESS = 0.25;
/** Au-delà de cet écart à la médiane de sa latitude, le rapport bleu/vert d'un pixel est une frange de bord. */
const FRINGE = 0.1;
/** Marge autour d'une frange, en degrés. */
const FRINGE_MARGIN_DEG = 2;
/** Une frange se tient à cette distance au plus de ce qui n'a pas été vu, en degrés. */
const FRINGE_REACH_DEG = 15;
/** Un nuage : plus brillant que sa latitude de cette part, dans le filtre rouge. */
const CLOUD = 1.15;

const lobe = (x, mean, left, right) =>
  Math.exp(-0.5 * ((x - mean) * (x < mean ? left : right)) ** 2);
const colourMatching = (nm) => [
  1.056 * lobe(nm, 599.8, 0.0264, 0.0323) +
    0.362 * lobe(nm, 442, 0.0624, 0.0374) -
    0.065 * lobe(nm, 501.1, 0.049, 0.0382),
  0.821 * lobe(nm, 568.8, 0.0213, 0.0247) +
    0.286 * lobe(nm, 530.9, 0.0613, 0.0322),
  1.217 * lobe(nm, 437, 0.0845, 0.0278) + 0.681 * lobe(nm, 459, 0.0385, 0.0725),
];
const daylight = (nm) => nm ** -5 / (Math.exp(1.4388e7 / (nm * 6504)) - 1);
const WHITE = [0.95047, 1, 1.08883];
const XYZ_TO_SRGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
];
const encode = (v) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

async function cached(name, url, refresh) {
  const path = resolve(CACHE, name);
  if (!existsSync(path) || refresh) {
    const { ok, status, body } = await fetchPatiently(
      url,
      {},
      { read: async (response) => Buffer.from(await response.arrayBuffer()) }
    );
    if (!ok) throw new Error(`${url} : ${status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, body);
  }
  return readFileSync(path);
}

/** Un plan FITS à virgule flottante 32 bits, la première ligne au nord. */
function readFits(bytes, name) {
  let end = 0;
  let header = '';
  do {
    header += bytes.toString('latin1', end, end + 2880);
    end += 2880;
  } while (!/END {77}/.test(header) && end < bytes.length);
  const card = (key) =>
    new RegExp(`${key.padEnd(8)}= *([^ /]+)`).exec(header)?.[1];
  // Les fichiers d'avant 2025 ne déclarent pas de licence (la page d'OPAL la donne) ; aucun ne doit en déclarer une autre.
  const licence = /LICENSE = '([^']*)'/.exec(header)?.[1].trim();
  if (card('BITPIX') !== '-32' || (licence && licence !== 'CC BY 4.0'))
    throw new Error(`${name} : format ou licence inattendus`);
  const width = Number(card('NAXIS1'));
  const height = Number(card('NAXIS2'));
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++)
    data[i] = bytes.readFloatBE(end + i * 4);
  return { width, height, data };
}

/** Matrice qui rend la couleur sRVB linéaire de trois albédos, et l'albédo de 1995 dans les trois filtres. */
function colourMatrix(spectrum, column, filters) {
  const reference = filters.map(([name, nm]) => {
    // F467M et F547M sont des filtres larges, les autres des raies.
    const half = name.endsWith('m') ? 10 : 1;
    const inside = spectrum.filter((row) => Math.abs(row[1] - nm) <= half);
    return inside.reduce((sum, row) => sum + row[column], 0) / inside.length;
  });
  const xyz = [0, 1, 2].map(() => [0, 0, 0]);
  const total = [0, 0, 0];
  const [a, b, c] = filters.map((filter) => filter[1]);
  for (const row of spectrum) {
    const nm = row[1];
    if (nm < 380 || nm > 780) continue;
    const t = nm < b ? (nm - a) / (b - a) : 1 + (nm - b) / (c - b);
    const at = Math.min(Math.max(t, 0), 2);
    const share = [0, 1, 2].map((k) => Math.max(0, 1 - Math.abs(at - k)));
    const eye = colourMatching(nm);
    for (let i = 0; i < 3; i++) {
      const weight = daylight(nm) * eye[i];
      total[i] += weight;
      for (let k = 0; k < 3; k++)
        xyz[i][k] += (weight * row[column] * share[k]) / reference[k];
    }
  }
  const matrix = XYZ_TO_SRGB.map((line) =>
    [0, 1, 2].map((k) =>
      line.reduce((sum, v, i) => sum + (v * WHITE[i] * xyz[i][k]) / total[i], 0)
    )
  );
  return { matrix, reference };
}

const median = (values) => {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[sorted.length >> 1];
};

/** Ce qu'on atteint depuis `from` en restant dans `through`, de proche en proche (la carte se referme en longitude). */
function flood(width, height, from, through) {
  const reached = new Uint8Array(width * height);
  const queue = [];
  const visit = (i) => {
    if (reached[i]) return;
    reached[i] = 1;
    queue.push(i);
  };
  for (let i = 0; i < reached.length; i++) if (from(i)) visit(i);
  while (queue.length) {
    const i = queue.pop();
    const x = i % width;
    const row = i - x;
    for (const next of [
      row + ((x + 1) % width),
      row + ((x + width - 1) % width),
      i - width,
      i + width,
    ])
      if (next >= 0 && next < reached.length && through(next)) visit(next);
  }
  return reached;
}

/** Élargit un masque de `radius` pixels dans les deux sens. */
function dilate(mask, width, height, radius) {
  const rows = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++)
    if (mask[i])
      for (let dx = -radius; dx <= radius; dx++)
        rows[i - (i % width) + (((i % width) + dx + width) % width)] = 1;
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++)
    if (rows[i])
      for (let dy = -radius; dy <= radius; dy++) {
        const to = i + dy * width;
        if (to >= 0 && to < mask.length) out[to] = 1;
      }
  return out;
}

/** 1 là où les trois filtres ont vu la même atmosphère. */
function observedMask(planes, width, height, pale) {
  const seen = new Uint8Array(width * height);
  for (let i = 0; i < seen.length; i++)
    seen[i] = planes.every((plane) => plane[i] > 0) ? 1 : 0;
  // Uranus et Neptune seulement : sur Jupiter et Saturne, un tel écart est un vrai nuage (vu le 2026-12-25).
  if (!pale) return seen;
  const ratio = (i) => planes[0][i] / planes[1][i];
  // La médiane d'une latitude ne vaut que si presque tous ses points s'y tiennent ; sinon, celle de la plus proche.
  const trusted = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let i = y * width; i < (y + 1) * width; i++) if (seen[i]) row.push(i);
    if (row.length < width * 0.5) continue;
    const middle = median(row.map(ratio));
    const far = row.filter((i) => Math.abs(ratio(i) / middle - 1) > FRINGE);
    if (far.length < row.length * 0.05)
      trusted.push({ y, middle, red: median(row.map((i) => planes[2][i])) });
  }
  const references = Array.from({ length: height }, (_, y) =>
    trusted.reduce((best, t) =>
      Math.abs(t.y - y) < Math.abs(best.y - y) ? t : best
    )
  );
  const degrees = width / 360;
  const unseen = seen.map((v) => 1 - v);
  const nearEdge = dilate(
    unseen,
    width,
    height,
    Math.round(FRINGE_REACH_DEG * degrees)
  );
  const wrong = unseen.map((v, i) => {
    if (v || !nearEdge[i]) return v;
    const { middle, red } = references[Math.floor(i / width)];
    // Un nuage clair s'écarte aussi, mais il est plus brillant dans le rouge que sa latitude : il reste.
    const cloud = planes[2][i] > red * CLOUD;
    return Math.abs(ratio(i) / middle - 1) > FRINGE && !cloud ? 1 : 0;
  });
  const cut = dilate(
    wrong,
    width,
    height,
    Math.round(FRINGE_MARGIN_DEG * degrees)
  );
  // Et un îlot resté au milieu des franges n'est pas une observation : on garde ce qui tient au reste du disque.
  const middleRow = trusted[trusted.length >> 1].y;
  return flood(
    width,
    height,
    (i) => Math.floor(i / width) === middleRow && !cut[i],
    (i) => !cut[i]
  );
}

const args = process.argv.slice(2);
const refresh = args.includes('--refresh');
const wanted = args.filter((arg) => !arg.startsWith('--'));
const spectrum = (await cached('1995low.tab', SPECTRUM, refresh))
  .toString('latin1')
  .split('\n')
  .map((line) => line.trim().split(/\s+/).map(Number))
  .filter((row) => row.length === 8);

for (const [body, { column, filters, maps }] of Object.entries(GIANTS))
  for (const [rotation, [cycle, version]] of Object.entries(maps)) {
    const id = `${body}-${rotation}`;
    if (wanted.length && !wanted.includes(id)) continue;
    const folder = `${OPAL}/cycle${cycle}/${body}`;
    const readmeName = `hlsp_opal_hst_wfc3-uvis_${body}-${rotation.slice(0, 4)}_all_v${version}_readme.txt`;
    const readme = (
      await cached(readmeName, `${folder}/${readmeName}`, refresh)
    ).toString('latin1');
    const { matrix, reference } = colourMatrix(spectrum, column, filters);
    let width = 0;
    let height = 0;
    const planes = [];
    for (const [filter] of filters) {
      const name = `hlsp_opal_hst_wfc3-uvis_${id}_f${filter}_v1_globalmap.fits`;
      const map = readFits(
        await cached(name, `${folder}/${name}`, refresh),
        name
      );
      ({ width, height } = map);
      const row = new RegExp(
        `^F${filter}\\s+([0-9.]+)\\s+([0-9.]+)`,
        'im'
      ).exec(readme);
      if (!row) throw new Error(`${id} : F${filter} absent du README`);
      const gain = (Number(row[2]) * 2) / (2 * Number(row[1]) + 1);
      planes.push(map.data.map((v) => v * gain));
    }
    const mask = observedMask(planes, width, height, filters === PALE);
    const mean = [0, 0, 0];
    const pixels = Buffer.alloc(width * height * 3);
    let area = 0;
    let clipped = 0;
    for (let y = 0; y < height; y++) {
      const cos = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!mask[i]) continue;
        const albedo = planes.map((plane) => plane[i]);
        for (let k = 0; k < 3; k++) {
          mean[k] += albedo[k] * cos;
          const v = matrix[k].reduce((sum, m, j) => sum + m * albedo[j], 0);
          if (v < 0 || v > 1) clipped++;
          // Le noir est réservé à « non observé ».
          pixels[i * 3 + k] = Math.max(
            1,
            Math.round(encode(Math.min(Math.max(v, 0), 1)))
          );
        }
        area += cos;
      }
    }
    const offsets = mean.map((sum, k) => sum / area / reference[k] - 1);
    console.log(
      `${id} : ${width} x ${height}, écart au spectre de 1995 ${offsets.map((v) => `${(v * 100).toFixed(1)} %`).join(', ')}, valeurs écrêtées ${clipped}`
    );
    if (offsets.some((v) => Math.abs(v) > WITNESS))
      throw new Error(`${id} : trop loin du spectre de 1995`);
    await sharp(pixels, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(resolve(CACHE, `${id}.png`));
  }

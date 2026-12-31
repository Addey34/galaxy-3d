/* global console, process */
/**
 * LA CARTE DE RYUGU, depuis les cartes que la JAXA publie depuis février 2026 (lot 22, 2026-12-31).
 *
 *   node scripts/compose-ryugu-map.mjs --in <dossier> --out ryugu.tif [--width 8192]
 *
 * Trois cartes de `data.darts.isas.jaxa.jp/pub/hayabusa2/map_product/`, flottantes, équirectangulaires, longitude 0 au bord gauche, Est à
 * droite, lues par leurs balises TIFF (aucune position écrite ici) :
 *   - l'ALBÉDO NORMAL à 550 nm (Yokota et al. 2021, 0,1 degré par pixel), pris Soleil dans le dos : presque aucune ombre ;
 *   - la mosaïque 1 (30 juin au 22 novembre 2018, 0,1 degré par pixel) et la mosaïque fine des basses latitudes (3 et 4 octobre 2018,
 *     0,036 degré par pixel) : de vraies photos, avec leurs rochers.
 * Le transfert de détail est celui de Lutetia et de 67P : l'albédo, multiplié par la photo DIVISÉE par sa version floutée. L'ombrage à grande
 * échelle du jour des photos, que l'application calcule, disparaît ; les rochers restent.
 *
 * CE QUE LES SOURCES NE SAVENT PAS. Au-delà de `POLE_FADE`, les deux mosaïques étirent des vues rasantes en rayons (regardé en projection
 * polaire) : leur détail s'y éteint, l'albédo seul reste. L'albédo lui-même y porte des taches de correction photométrique ratée : au-delà de
 * `ALBEDO_TRUST`, il est ramené à sa version floutée, bornée à `ALBEDO_SPREAD` autour de la médiane. Aucun détail n'est inventé.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeFloatTiff } from './float-tiff.mjs';
import { readTiffTags } from './geotiff-grid.mjs';

const FILES = {
  albedo: 'v-band_Normal_albedo_map.tif',
  mosaic: 'hyb2_onc_Global_01_l3dm_v06.tif',
  fine: 'hyb2_onc_20181003_MSC_l3dm_v06.tif',
};
/** Latitudes, en degrés, entre lesquelles le détail des photos s'éteint. */
const POLE_FADE = [62, 72];
/** Latitudes entre lesquelles l'albédo passe de sa valeur mesurée à sa version floutée et bornée. */
const ALBEDO_TRUST = [58, 68];
const ALBEDO_SPREAD = 0.04;
/** Rayon du flou qui sépare le détail de l'ombrage, en degrés de sol. */
const DETAIL_DEG = 1.5;
/** Bornes du détail : une ombre portée ne descend pas au noir, un rocher clair ne sature pas. */
const DETAIL_RANGE = [0.45, 1.7];

/** Une bande flottante non compressée et son cadre, lus dans les balises TIFF et GeoTIFF. */
export function floatTiff(buffer) {
  const tags = readTiffTags(buffer);
  const tag = (id) => tags.get(id) ?? [];
  const width = tag(256)[0];
  const height = tag(257)[0];
  const bytes = tag(258)[0] / 8;
  if (tag(259)[0] !== 1 || tag(339)[0] !== 3)
    throw new Error('bande flottante non compressée attendue');
  const strips = tag(273);
  const rows = tag(278)[0];
  const [step] = tag(33550);
  const tie = tag(33922);
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = strips[Math.floor(y / rows)] + (y % rows) * width * bytes;
    for (let x = 0; x < width; x++) {
      const v =
        bytes === 8
          ? buffer.readDoubleLE(row + x * 8)
          : buffer.readFloatLE(row + x * 4);
      values[y * width + x] = v > 0 && v < 1 ? v : NaN;
    }
  }
  return { width, height, step, west: tie[3], north: tie[4], values };
}

/**
 * Flou en boîte, deux passes, qui ignore les trous ; le rayon est un angle de SOL : en longitude il grandit comme 1/cos(latitude). Rend aussi la
 * part de pixels mesurés sous la boîte, qui sert à fondre un bord de mosaïque.
 */
export function groundBlur(map, degrees) {
  const { width, height, step, north } = map;
  const wraps = Math.abs(width * step - 360) < step;
  let value = Float32Array.from(map.values, (v) => (Number.isNaN(v) ? 0 : v));
  let weight = Float32Array.from(map.values, (v) => (Number.isNaN(v) ? 0 : 1));
  const line = (input, count, at, radius, wrap) => {
    const out = new Float32Array(count);
    let sum = 0;
    const get = (i) =>
      wrap
        ? input[at(((i % count) + count) % count)]
        : i < 0 || i >= count
          ? 0
          : input[at(i)];
    for (let i = -radius; i <= radius; i++) sum += get(i);
    for (let i = 0; i < count; i++) {
      out[i] = sum / (2 * radius + 1);
      sum += get(i + radius + 1) - get(i - radius);
    }
    return out;
  };
  const pass = (input) => {
    const across = new Float32Array(input.length);
    for (let y = 0; y < height; y++) {
      const lat = north - (y + 0.5) * step;
      const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
      const radius = Math.min(
        (width - 1) >> 1,
        Math.round(degrees / cos / step)
      );
      across.set(
        line(input, width, (x) => y * width + x, radius, wraps),
        y * width
      );
    }
    const out = new Float32Array(input.length);
    const radius = Math.round(degrees / step);
    for (let x = 0; x < width; x++) {
      const column = line(across, height, (y) => y * width + x, radius, false);
      for (let y = 0; y < height; y++) out[y * width + x] = column[y];
    }
    return out;
  };
  for (let i = 0; i < 2; i++) {
    value = pass(value);
    weight = pass(weight);
  }
  return {
    mean: value.map((v, i) => (weight[i] > 1e-3 ? v / weight[i] : NaN)),
    share: weight,
  };
}

/** Lecture bilinéaire à une position de sol ; un voisin sans mesure rend la lecture vide. */
export function sampleAt(map, values, lat, lon) {
  const { width, height, step, west, north } = map;
  const y = (north - lat) / step - 0.5;
  const x = (((lon - west) % 360) + 360) % 360;
  const fx = x / step - 0.5;
  const y0 = Math.floor(y);
  const x0 = Math.floor(fx);
  if (y0 < -1 || y0 >= height) return NaN;
  const at = (r, c) =>
    values[
      Math.min(height - 1, Math.max(0, r)) * width +
        (((c % width) + width) % width)
    ];
  const v = y - y0;
  const u = fx - x0;
  return (
    (at(y0, x0) * (1 - u) + at(y0, x0 + 1) * u) * (1 - v) +
    (at(y0 + 1, x0) * (1 - u) + at(y0 + 1, x0 + 1) * u) * v
  );
}

/** 1 sous la première borne, 0 au-delà de la seconde, fondu lisse entre les deux. */
const fade = (value, [from, to]) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return 1 - t * t * (3 - 2 * t);
};

function detailOf(map) {
  const blurred = groundBlur(map, DETAIL_DEG);
  return {
    values: map.values.map((v, i) =>
      Math.min(DETAIL_RANGE[1], Math.max(DETAIL_RANGE[0], v / blurred.mean[i]))
    ),
    // Un bord de mosaïque (moins de la moitié de la boîte mesurée) ne compte pas ; plein à 90 %.
    weight: blurred.share.map((s) => 1 - fade(s, [0.5, 0.9])),
  };
}

export function composeRyugu({ albedo, mosaic, fine }, width) {
  const height = width / 2;
  const sorted = albedo.values.filter((v) => !Number.isNaN(v)).sort();
  const median = sorted[sorted.length >> 1];
  const smooth = groundBlur(albedo, DETAIL_DEG).mean.map((v) =>
    Number.isNaN(v)
      ? median
      : Math.min(
          median * (1 + ALBEDO_SPREAD),
          Math.max(median * (1 - ALBEDO_SPREAD), v)
        )
  );
  const wide = detailOf(mosaic);
  const near = detailOf(fine);
  const out = new Float32Array(width * height);
  let area = 0;
  let seen = 0;
  let sharpArea = 0;
  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) * 180) / height;
    const cos = Math.cos((lat * Math.PI) / 180);
    const polar = fade(Math.abs(lat), POLE_FADE);
    const trust = fade(Math.abs(lat), ALBEDO_TRUST);
    for (let x = 0; x < width; x++) {
      const lon = ((x + 0.5) * 360) / width;
      const base = sampleAt(albedo, smooth, lat, lon);
      const own = sampleAt(albedo, albedo.values, lat, lon);
      const ground = Number.isNaN(own) ? base : base + (own - base) * trust;
      const d1 = sampleAt(mosaic, wide.values, lat, lon);
      const w1 = Number.isNaN(d1)
        ? 0
        : polar * sampleAt(mosaic, wide.weight, lat, lon);
      const d2 = sampleAt(fine, near.values, lat, lon);
      const w2 = Number.isNaN(d2) ? 0 : sampleAt(fine, near.weight, lat, lon);
      let detail = w1 > 0 ? 1 + (d1 - 1) * w1 : 1;
      if (w2 > 0) detail += (d2 - detail) * w2;
      out[y * width + x] = ground * detail;
      area += cos;
      if (Math.max(w1, w2) > 0.5) seen += cos;
      if (w2 > 0.5) sharpArea += cos;
    }
  }
  return {
    values: out,
    width,
    height,
    seen: seen / area,
    fine: sharpArea / area,
  };
}

if (process.argv[1]?.endsWith('compose-ryugu-map.mjs')) {
  const option = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const dir = option('--in');
  const target = option('--out');
  if (!dir || !target) {
    console.error(
      'usage : node scripts/compose-ryugu-map.mjs --in <dossier> --out <fichier.tif> [--width 8192]'
    );
    process.exit(2);
  }
  const maps = Object.fromEntries(
    Object.entries(FILES).map(([key, file]) => [
      key,
      floatTiff(readFileSync(join(dir, file))),
    ])
  );
  const map = composeRyugu(maps, Number(option('--width') ?? 8192));
  writeFloatTiff(target, map.values, map.width, map.height);
  console.log(
    `${target} : ${map.width} x ${map.height}, sol photographié ${(map.seen * 100).toFixed(1)} %, dont ${(map.fine * 100).toFixed(1)} % par la mosaïque fine`
  );
}

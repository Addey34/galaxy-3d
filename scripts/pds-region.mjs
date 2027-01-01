import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/**
 * MODE RÉGION (GAL-IMMERSION-003B-PDS-001) : la source est un produit PDS3 ISIS (mosaïque ROI de
 * LROC) à UN canal flottant 32 bits, équirectangulaire, qui ne couvre qu'une petite emprise. La
 * pyramide n'est PAS globale : seules les tuiles de la grille 2 x 1 (même grille que la base) dont
 * TOUS les échantillons viennent de pixels valides sont écrites, aux niveaux listés par la recette.
 * Les autres restent absentes (le service répond 404, le moteur retombe sur la base). La géométrie
 * est LUE à l'étiquette de l'IMG (jamais recopiée de la recette), puis confrontée à ses emprises.
 */
export function parsePds3Header(buffer) {
  const text = buffer.subarray(0, 65536).toString('latin1');
  const end = text.search(/\r?\nEND\r?\n/);
  if (end < 0) throw new Error('étiquette PDS3 sans END');
  const header = text.slice(0, end);
  const value = (key) => {
    // `^IMAGE` : le chapeau est un caractère d'ancrage d'expression régulière, à échapper.
    const escaped = key.replaceAll('^', '\\^');
    const match = new RegExp(`^\\s*${escaped}\\s*=\\s*([^\\r\\n]+)`, 'm').exec(
      header
    );
    if (!match) throw new Error(`étiquette : ${key} absent`);
    return match[1]
      .replace(/<[^>]*>/g, '')
      .replace(/"/g, '')
      .trim();
  };
  return { value, number: (key) => Number(value(key)) };
}

/** Une longitude est ramenée dans ]-180, 180] (la matrice du moteur) ; un produit ne franchit pas 180 °. */
export function normalizeLongitude(lon) {
  return lon > 180 ? lon - 360 : lon;
}

export function readRegionSource(file, source) {
  const buffer = readFileSync(file);
  const label = parsePds3Header(buffer);
  const need = (key, expected) => {
    if (label.value(key) !== expected)
      throw new Error(`${key} = ${label.value(key)}, attendu ${expected}`);
  };
  need('PRODUCT_ID', source.productId);
  need('PRODUCT_VERSION_ID', source.productVersion);
  const polar = label.value('MAP_PROJECTION_TYPE') === 'POLAR STEREOGRAPHIC';
  if (!polar) need('MAP_PROJECTION_TYPE', 'EQUIRECTANGULAR');
  const sample = sampleReader(label);
  need('BANDS', '1');
  need('POSITIVE_LONGITUDE_DIRECTION', 'EAST');
  need('PROJECTION_LATITUDE_TYPE', 'PLANETOCENTRIC');
  const radiusKm = label.number('A_AXIS_RADIUS');
  if (
    radiusKm !== label.number('B_AXIS_RADIUS') ||
    radiusKm !== label.number('C_AXIS_RADIUS')
  )
    throw new Error('la source ne tourne pas sur une sphère');
  const width = label.number('LINE_SAMPLES');
  const height = label.number('LINES');
  const recordBytes = label.number('RECORD_BYTES');
  const offset = (label.number('^IMAGE') - 1) * recordBytes;
  // Un EXTRAIT (`source.rows`, `region-source.fetchRegionSource`) : l'étiquette du produit entier, puis ces lignes seulement.
  const held = source.rows ?? { first: 0, count: height };
  if (buffer.length !== offset + width * held.count * sample.bytes)
    throw new Error(
      `${buffer.length} octets pour ${offset + width * held.count * sample.bytes} attendus`
    );
  const pixelsPerDegree = label.number('MAP_RESOLUTION');
  // Conventions ISIS : le centre du pixel supérieur gauche est (ligne 1, échantillon 1), les
  // décalages de projection sont comptés depuis lui jusqu'à l'ORIGINE (latitude 0, longitude
  // CENTER_LONGITUDE) ; CENTER_LATITUDE est le parallèle d'échelle vraie : la longueur d'un degré
  // de longitude y est celle de la latitude, multipliée par son cosinus.
  const standardParallel = label.number('CENTER_LATITUDE');
  const centerLongitude = label.number('CENTER_LONGITUDE');
  const pixelsPerDegreeLon =
    pixelsPerDegree * Math.cos((standardParallel * Math.PI) / 180);
  if (polar)
    return readPolar({
      buffer,
      label,
      sample,
      offset,
      width,
      height,
      radiusKm,
      pixelsPerDegree,
      standardParallel,
      centerLongitude,
      held,
      window: source.window,
      enclosedShadows: source.enclosedShadows,
    });
  const latTop = label.number('LINE_PROJECTION_OFFSET') / pixelsPerDegree;
  const lonWest =
    centerLongitude -
    label.number('SAMPLE_PROJECTION_OFFSET') / pixelsPerDegreeLon;
  // Confrontation aux emprises que l'étiquette publie : un écart de plus de deux pixels est une
  // lecture fausse de la géoréférence, jamais une tolérance à élargir.
  const twoPixels = 2 / pixelsPerDegree;
  const checks = [
    ['MAXIMUM_LATITUDE', latTop],
    ['MINIMUM_LATITUDE', latTop - (height - 1) / pixelsPerDegree],
    ['WESTERNMOST_LONGITUDE', lonWest],
    ['EASTERNMOST_LONGITUDE', lonWest + (width - 1) / pixelsPerDegreeLon],
  ];
  const deviations = {};
  for (const [key, computed] of checks) {
    deviations[key] = computed - label.number(key);
    if (
      Math.abs(deviations[key]) >
      (key.endsWith('LATITUDE') ? twoPixels : 2 / pixelsPerDegreeLon)
    )
      throw new Error(
        `${key} : ${computed} calculé, ${label.number(key)} publié`
      );
  }
  // FENÊTRE (GAL-REGIONAL-EXPLORATION-001) : une recette peut ne garder qu'une partie d'un produit
  // (`source.window` = { west, east, south, north } en degrés ; le CENTRE des pixels décide). La lecture
  // de l'étiquette, ses confrontations et le SHA-256 restent ceux du produit ENTIER.
  let row0 = 0;
  let col0 = 0;
  let outWidth = width;
  let outHeight = height;
  if (source.window) {
    // La recette écrit ses longitudes de -180 à 180 ; le produit peut compter de 0 à 360 (Apollo 12 : 336,5 °E).
    const turn = lonWest > 180 ? 360 : 0;
    const w = {
      ...source.window,
      west: source.window.west + turn,
      east: source.window.east + turn,
    };
    row0 = Math.max(0, Math.ceil((latTop - w.north) * pixelsPerDegree));
    const row1 = Math.min(
      height - 1,
      Math.floor((latTop - w.south) * pixelsPerDegree)
    );
    col0 = Math.max(0, Math.ceil((w.west - lonWest) * pixelsPerDegreeLon));
    const col1 = Math.min(
      width - 1,
      Math.floor((w.east - lonWest) * pixelsPerDegreeLon)
    );
    if (row1 < row0 || col1 < col0) throw new Error('fenêtre hors du produit');
    outWidth = col1 - col0 + 1;
    outHeight = row1 - row0 + 1;
  }
  if (row0 < held.first || row0 + outHeight > held.first + held.count)
    throw new Error("la fenêtre sort des lignes de l'extrait");
  const data = new Float32Array(outWidth * outHeight);
  for (let y = 0; y < outHeight; y++) {
    const from =
      offset + ((row0 - held.first + y) * width + col0) * sample.bytes;
    for (let x = 0; x < outWidth; x++)
      data[y * outWidth + x] = sample.read(buffer, from + x * sample.bytes);
  }
  if (sample.shadow !== undefined && sample.shadow !== null)
    fillShadows(data, outWidth, sample.shadow);
  return {
    sha256: createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.length,
    width: outWidth,
    height: outHeight,
    productWidth: width,
    productHeight: height,
    radiusKm,
    pixelsPerDegree,
    pixelsPerDegreeLon,
    latTop: latTop - row0 / pixelsPerDegree,
    // Longitude EST de 0 à 360 dans le produit (Apollo 12 : 336,2 °E), de -180 à 180 dans la matrice du moteur.
    lonWest: normalizeLongitude(lonWest + col0 / pixelsPerDegreeLon),
    data,
    deviations,
    sampleFormat: sample.format,
    label: productLabel(label, standardParallel, centerLongitude),
  };
}

const productLabel = (label, standardParallel, centerLongitude) => ({
  productId: label.value('PRODUCT_ID'),
  version: label.value('PRODUCT_VERSION_ID'),
  created: label.value('PRODUCT_CREATION_TIME'),
  standardParallel,
  centerLongitude,
});

/**
 * Comment lire UN échantillon : les mosaïques ROI sont en flottants 32 bits, les ortho-images des modèles de terrain (`NAC_DTM_…_2M`) en
 * entiers de 16 ou 8 bits, avec l'échelle et les codes réservés que l'étiquette publie. « Sans donnée » devient NaN ; un échantillon
 * saturé garde la plus basse ou la plus haute valeur ordinaire, c'est une ombre ou un éclat, pas un trou.
 */
export function sampleReader(label) {
  const type = label.value('SAMPLE_TYPE');
  const bits = label.number('SAMPLE_BITS');
  if (type === 'PC_REAL' && bits === 32)
    return { bytes: 4, format: null, read: (b, at) => b.readFloatLE(at) };
  const raw = {
    'LSB_INTEGER 16': (b, at) => b.readInt16LE(at),
    'LSB_UNSIGNED_INTEGER 16': (b, at) => b.readUInt16LE(at),
    'MSB_UNSIGNED_INTEGER 8': (b, at) => b[at],
  }[`${type} ${bits}`];
  if (!raw) throw new Error(`échantillon ${type} ${bits} bits non prévu`);
  const scale = label.number('SCALING_FACTOR');
  const shift = label.number('OFFSET');
  const empty = label.number('CORE_NULL');
  const code = (key) => label.number(`CORE_${key}_SATURATION`);
  const low = Math.max(code('LOW_REPR'), code('LOW_INSTR')) + 1;
  const reservedHigh = Math.min(code('HIGH_REPR'), code('HIGH_INSTR'));
  // Codes hauts rangés EN BAS de l'échelle (ISIS, entiers signés : -32765, -32764), ou en haut (non signés).
  const highIsLow = reservedHigh < low + 8;
  const top = highIsLow ? 32767 : reservedHigh - 1;
  const floor = highIsLow
    ? Math.max(code('HIGH_REPR'), code('HIGH_INSTR')) + 1
    : low;
  return {
    bytes: bits / 8,
    format: `PDS3 ${type} ${bits} bits`,
    // Le même code pour « sans donnée » et pour « ombre noire » (Luna 24, 8 bits) : voir `fillShadows`.
    shadow: empty === code('LOW_REPR') ? empty * scale + shift : null,
    read(b, at) {
      const v = raw(b, at);
      if (v === empty) return NaN;
      const kept =
        highIsLow && v >= reservedHigh && v < floor
          ? top
          : Math.min(top, Math.max(floor, v));
      return kept * scale + shift;
    },
  };
}

/** Plus long trou, en pixels d'une ligne, encore lu comme une ombre et non comme une absence d'image. */
const SHADOW_RUN_PX = 32;

/**
 * Quand un produit code « noir » et « sans donnée » par le même nombre, les fonds de cratère à l'ombre passent pour des trous et toute
 * tuile qui en contient un est écartée (Luna 24 : 241 tuiles sur 1 496). Un trou court ENTRE deux pixels valides d'une ligne est une ombre.
 */
export function fillShadows(data, width, shadow) {
  for (let from = 0; from < data.length; from += width) {
    let last = -1;
    for (let x = 0; x < width; x++) {
      if (Number.isNaN(data[from + x])) continue;
      if (last >= 0 && x - last > 1 && x - last - 1 <= SHADOW_RUN_PX)
        data.fill(shadow, from + last + 1, from + x);
      last = x;
    }
  }
  return data;
}

/** Jusqu'à cette taille, un trou entouré d'image prend la valeur sombre de son bord, quel que soit ce bord. */
const PEBBLE_PX = 9;

/**
 * Les trous ENTOURÉS d'image d'une ortho-image rasante (Odysseus, 80° sud) : le relief stéréo n'a pas de valeur au fond des cratères à
 * l'ombre, et la carte générale y mettait des taches claires. Chaque trou qui ne touche pas l'extérieur de la bande prend la valeur du quart
 * le plus sombre de son bord ; le reste demeure sans donnée. À ne demander (`source.enclosedShadows`) que si `rims` montre des bords sombres.
 */
export function fillEnclosedShadows(data, width, darkestRim = Infinity) {
  const height = data.length / width;
  const seen = new Uint8Array(data.length);
  const stack = [];
  const push = (i, rim) => {
    if (seen[i]) return;
    if (Number.isNaN(data[i])) {
      seen[i] = 1;
      stack.push(i);
    } else if (rim) rim.push(data[i]);
  };
  const flood = (rim, found) => {
    while (stack.length) {
      const i = stack.pop();
      found?.push(i);
      const x = i % width;
      if (x > 0) push(i - 1, rim);
      if (x < width - 1) push(i + 1, rim);
      if (i >= width) push(i - width, rim);
      if (i < data.length - width) push(i + width, rim);
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push(data.length - 1 - x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }
  flood();
  const rims = [];
  let filled = 0;
  for (let start = 0; start < data.length; start++) {
    if (seen[start] || !Number.isNaN(data[start])) continue;
    const rim = [];
    const found = [];
    push(start);
    flood(rim, found);
    rim.sort((a, b) => a - b);
    // Un bord clair : une vraie absence d'image, laissée telle quelle. Quelques pixels : l'ombre d'une pierre, sans bord sombre.
    if (found.length > PEBBLE_PX && !(rim[rim.length >> 1] <= darkestRim))
      continue;
    const dark = rim[rim.length >> 2];
    for (const i of found) data[i] = dark;
    filled += found.length;
    rims.push({ pixels: found.length, median: rim[rim.length >> 1], dark });
  }
  return { filled, rims };
}

/**
 * Une ortho-image en STÉRÉOGRAPHIQUE POLAIRE (le site de Chandrayaan-3, 69° sud) : l'échelle est vraie au parallèle publié, la longitude
 * centrale est verticale. L'emprise à cuire est son cadre.
 */
function readPolar(source) {
  const { buffer, label, sample, offset, width, height, radiusKm, held } =
    source;
  const { pixelsPerDegree, standardParallel, centerLongitude } = source;
  const scaleM = label.number('MAP_SCALE');
  const polar = {
    radiusM: radiusKm * 1000,
    scale: (1 + Math.sin((Math.abs(standardParallel) * Math.PI) / 180)) / 2,
    pole: Math.sign(standardParallel),
    lon0: centerLongitude,
    originX: -label.number('SAMPLE_PROJECTION_OFFSET') * scaleM,
    originY: label.number('LINE_PROJECTION_OFFSET') * scaleM,
    scaleM,
  };
  const at = (x, y) => geographicOfPolar(polar, x, y);
  const axis = -polar.originX / scaleM;
  const right = width - 1;
  const bottom = height - 1;
  const corners = [at(0, 0), at(right, 0), at(0, bottom), at(right, bottom)];
  const edge = [...corners, at(axis, 0), at(axis, bottom)];
  // Les étiquettes publient leur emprise de trois façons, retrouvées par la mesure. Celle de Chandrayaan-3 : des points précis (le milieu du
  // bord haut sous la longitude centrale, les deux coins du haut, le coin bas gauche). Celle d'Odysseus : les vrais extrêmes du cadre, l'axe
  // compris s'il le traverse. Celle de la mosaïque d'Athena : l'étendue de ses images, dont seul le bord haut est celui du cadre ; le reste
  // doit tenir dedans. L'une d'elles doit tomber juste, à cinq pixels près au sol, en entier.
  const published = {
    MAXIMUM_LATITUDE: label.number('MAXIMUM_LATITUDE'),
    MINIMUM_LATITUDE: label.number('MINIMUM_LATITUDE'),
    WESTERNMOST_LONGITUDE: label.number('WESTERNMOST_LONGITUDE'),
    EASTERNMOST_LONGITUDE: label.number('EASTERNMOST_LONGITUDE'),
  };
  const keys = Object.keys(published);
  const crossed = axis >= 0 && axis <= right ? edge : corners;
  const extremes = (key) => crossed.map((e) => e[key]);
  const frame = [
    Math.max(...extremes('lat')),
    Math.min(...extremes('lat')),
    Math.min(...extremes('lon')),
    Math.max(...extremes('lon')),
  ];
  const [north, south, west, east] = Object.values(published);
  const inside = south >= frame[1] && west >= frame[2] && east <= frame[3];
  // Un degré de longitude, si près du pôle, est bien plus court au sol qu'un degré de latitude.
  const eastPixels =
    pixelsPerDegree *
    Math.cos((Math.min(Math.abs(north), Math.abs(south)) * Math.PI) / 180);
  const worst = (deviation) =>
    Math.max(
      ...keys.map(
        (key) =>
          Math.abs(deviation[key]) *
          (key.endsWith('LATITUDE') ? pixelsPerDegree : eastPixels)
      )
    );
  const deviations = [
    [at(axis, 0).lat, at(0, bottom).lat, at(0, 0).lon, at(right, 0).lon],
    frame,
    ...(inside ? [[at(axis, 0).lat, south, west, east]] : []),
  ]
    .map((read) =>
      Object.fromEntries(keys.map((key, i) => [key, read[i] - published[key]]))
    )
    .reduce((a, b) => (worst(b) < worst(a) ? b : a));
  if (worst(deviations) > 5)
    throw new Error(
      `emprise de l'étiquette : ${worst(deviations).toFixed(1)} pixels d'écart (${JSON.stringify(deviations)})`
    );
  // L'emprise à cuire est le vrai cadre, ou la fenêtre que la recette y découpe (GAL-REGIONAL-EXPLORATION-001).
  const window = source.window ?? {
    west: normalizeLongitude(Math.min(...edge.map((e) => e.lon))),
    east: normalizeLongitude(Math.max(...edge.map((e) => e.lon))),
    south: Math.min(...edge.map((e) => e.lat)),
    north: Math.max(...edge.map((e) => e.lat)),
  };
  // Un EXTRAIT : le cadre vient d'être confronté à l'étiquette du produit entier, l'origine descend à sa première ligne.
  polar.originY -= held.first * scaleM;
  const data = new Float32Array(width * held.count);
  for (let i = 0; i < data.length; i++)
    data[i] = sample.read(buffer, offset + i * sample.bytes);
  if (source.enclosedShadows) fillEnclosedShadows(data, width);
  return {
    sha256: createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.length,
    width,
    height: held.count,
    productWidth: width,
    productHeight: height,
    radiusKm,
    pixelsPerDegree,
    pixelsPerDegreeLon: pixelsPerDegree,
    latTop: window.north,
    lonWest: window.west,
    window,
    polar,
    data,
    deviations,
    sampleFormat: sample.format,
    label: productLabel(label, standardParallel, centerLongitude),
  };
}

function geographicOfPolar(polar, x, y) {
  const east = polar.originX + x * polar.scaleM;
  const north = polar.originY - y * polar.scaleM;
  const rho = Math.hypot(east, north);
  const colatitude =
    2 * Math.atan(rho / (2 * polar.radiusM * polar.scale)) * (180 / Math.PI);
  return {
    lat: polar.pole * (90 - colatitude),
    lon: polar.lon0 + (Math.atan2(east, -polar.pole * north) * 180) / Math.PI,
  };
}

export const isNull = (v) => !(v > -1e30);

/**
 * Où tombe un point (latitude, longitude planétocentriques, degrés) dans la source : `x` est
 * l'ÉCHANTILLON (colonne, vers l'est) et `y` la LIGNE (vers le sud), au centre du pixel (0, 0)
 * pour (0, 0). C'est la seule fonction qui relie la géographie aux indices du tableau.
 */
export function sourceCoordinates(src, lat, lon) {
  // Image en stéréographique polaire (Phoenix au nord, Chandrayaan-3 au sud) : le point est projeté sur le plan du pôle.
  if (src.polar) {
    const { radiusM, scale, pole, lon0, originX, originY, scaleM } = src.polar;
    const rho =
      2 *
      radiusM *
      scale *
      Math.tan(Math.PI / 4 - (Math.abs(lat) * Math.PI) / 360);
    const a = ((lon - lon0) * Math.PI) / 180;
    return {
      x: (rho * Math.sin(a) - originX) / scaleM,
      y: (originY + pole * rho * Math.cos(a)) / scaleM,
    };
  }
  return {
    x: (lon - src.lonWest) * src.pixelsPerDegreeLon,
    y: (src.latTop - lat) * src.pixelsPerDegree,
  };
}

/** L'emprise géographique d'une source, aux CENTRES de ses pixels de bord ; la fenêtre demandée pour une image polaire, penchée. */
export function regionExtent(src) {
  if (src.polar)
    return {
      lonWest: src.window.west,
      lonEast: src.window.east,
      latSouth: src.window.south,
      latTop: src.window.north,
    };
  return {
    lonWest: src.lonWest,
    lonEast: src.lonWest + (src.width - 1) / src.pixelsPerDegreeLon,
    latSouth: src.latTop - (src.height - 1) / src.pixelsPerDegree,
    latTop: src.latTop,
  };
}

/** Une tuile de la grille 2 x 1 rééchantillonnée en 8 bits ; `null` si un échantillon n'est pas valide. */
export function resampleTile(src, level, row, column, tileSizePx, dnPerUnit) {
  const { west, north, step } = tileGrid(level, row, column, tileSizePx);
  const sub = subSamples(src, step, 3);
  const out = Buffer.allocUnsafe(tileSizePx * tileSizePx);
  for (let py = 0; py < tileSizePx; py++)
    for (let px = 0; px < tileSizePx; px++) {
      const value = regionValue(src, west, north, step, sub, px, py);
      if (Number.isNaN(value)) return null;
      out[py * tileSizePx + px] = Math.max(
        0,
        Math.min(255, Math.round(value * dnPerUnit))
      );
    }
  return out;
}

function tileGrid(level, row, column, tileSizePx) {
  const tileDeg = 180 / 2 ** level;
  return {
    west: -180 + column * tileDeg,
    north: 90 - row * tileDeg,
    step: tileDeg / tileSizePx,
  };
}

/**
 * Pas de la tuile en pixels source : au-delà de 1,25, réduction, on moyenne 3 x 3 points. Une tuile complétée va jusqu'aux niveaux les plus
 * grossiers (l'image y tient en quelques pixels) : elle en moyenne davantage. Les tuiles pleines gardent 3, sinon les régions déjà en ligne
 * ne se recuiraient plus à l'identique.
 */
function subSamples(src, step, most) {
  const footprint = step * src.pixelsPerDegree;
  if (footprint <= 1.25) return 1;
  return Math.max(3, Math.min(most, Math.ceil(footprint / 2)));
}

/** La valeur de l'image dans un pixel de tuile, moyennée ; NaN si un seul échantillon manque. L'image incrustée, plus fine, passe devant. */
function regionValue(src, west, north, step, sub, px, py) {
  if (src.inset) {
    const finer = src.inset;
    const value = regionValue(
      finer,
      west,
      north,
      step,
      subSamples(finer, step, 12),
      px,
      py
    );
    if (!Number.isNaN(value)) return value;
  }
  let sum = 0;
  for (let sy = 0; sy < sub; sy++)
    for (let sx = 0; sx < sub; sx++) {
      const lon = west + (px + (sx + 0.5) / sub) * step;
      const lat = north - (py + (sy + 0.5) / sub) * step;
      const { x, y } = sourceCoordinates(src, lat, lon);
      if (x < 0 || y < 0 || x > src.width - 1 || y > src.height - 1) return NaN;
      const x0 = Math.min(Math.floor(x), src.width - 2);
      const y0 = Math.min(Math.floor(y), src.height - 2);
      const fx = x - x0;
      const fy = y - y0;
      const a = src.data[y0 * src.width + x0];
      const b = src.data[y0 * src.width + x0 + 1];
      const c = src.data[(y0 + 1) * src.width + x0];
      const d = src.data[(y0 + 1) * src.width + x0 + 1];
      if (isNull(a) || isNull(b) || isNull(c) || isNull(d)) return NaN;
      sum += (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  return sum / (sub * sub);
}

/** Pas de la grille de sondage qui dit si une tuile montre un peu de l'image : 16 x 16 points. */
const PROBE_STEP = 16;

/**
 * Une tuile À CHEVAL sur le bord de l'image (ou sur un trou) : l'image où elle existe, la carte générale ailleurs, soit ce que l'écran
 * montrerait à cet endroit. Sans elle, une bande étroite ne se voyait qu'en damier, et un site pouvait tomber dans un carreau vide.
 * Rend les octets RVB et la part montrée par l'image, ou `null` quand le sondage n'en trouve rien ; `always` : même sans rien trouver.
 */
export function resampleFilledTile(
  src,
  level,
  row,
  column,
  tileSizePx,
  dnPerUnit,
  baseAt,
  always = false
) {
  const { west, north, step } = tileGrid(level, row, column, tileSizePx);
  const sub = subSamples(src, step, 12);
  let seen = always;
  for (let py = PROBE_STEP / 2; py < tileSizePx && !seen; py += PROBE_STEP)
    for (let px = PROBE_STEP / 2; px < tileSizePx && !seen; px += PROBE_STEP)
      seen = !Number.isNaN(regionValue(src, west, north, step, sub, px, py));
  if (!seen) return null;
  const out = Buffer.allocUnsafe(tileSizePx * tileSizePx * 3);
  const colour = [0, 0, 0];
  let shown = 0;
  for (let py = 0; py < tileSizePx; py++)
    for (let px = 0; px < tileSizePx; px++) {
      const at = (py * tileSizePx + px) * 3;
      const value = regionValue(src, west, north, step, sub, px, py);
      if (Number.isNaN(value))
        baseAt(north - (py + 0.5) * step, west + (px + 0.5) * step, colour);
      else {
        shown += 1;
        colour.fill(value * dnPerUnit);
      }
      for (let k = 0; k < 3; k++)
        out[at + k] = Math.max(0, Math.min(255, Math.round(colour[k])));
    }
  return { data: out, share: shown / (tileSizePx * tileSizePx) };
}

/**
 * Photométrie de la conversion 8 bits, mesurée sur les échantillons VALIDES de la source :
 * part écrêtée en haut (niveau >= 254,5), part à zéro (réflectance <= 0 : bruit ou ombre profonde),
 * valeur maximale. Les pixels nuls ne sont jamais encodés (une tuile qui en contient est omise).
 */
export function photometryStats(src, dnPerUnit) {
  let valid = 0;
  let clipped = 0;
  let zero = 0;
  let max = -Infinity;
  let sum = 0;
  for (let i = 0; i < src.data.length; i++) {
    const v = src.data[i];
    if (isNull(v)) continue;
    valid += 1;
    sum += v;
    if (v > max) max = v;
    const dn = v * dnPerUnit;
    if (dn >= 254.5) clipped += 1;
    if (dn <= 0.5) zero += 1;
  }
  return {
    validSamples: valid,
    nullSamples: src.data.length - valid,
    meanReflectance: sum / valid,
    maxReflectance: max,
    clippedHighFraction: clipped / valid,
    zeroFraction: zero / valid,
  };
}

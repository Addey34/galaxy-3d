#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES CRATÈRES NEUFS DE MARS (lot 64) : des trous nés entre deux photos prises depuis l'orbite → `public/assets/mars-new-craters/craters.json`.
 *
 * Deux sources :
 *   - « New Craters on Mars: An Updated Catalog » (Daubar et al. 2022, Zenodo 6604912, CC BY 4.0) : 1 203 lieux, la dernière photo sans le
 *     trou, la première avec, sa largeur, et s'il y a de la glace. Classeur Excel, lu ici sans dépendance ;
 *   - les pages de la NASA sur le cratère du 24 décembre 2021 (trop récent pour le catalogue) et sur celui de mars 2012 : chaque nombre est
 *     cherché, avec sa phrase, dans la page lue.
 *
 * TÉMOINS, sans lesquels rien n'est écrit : les comptes que l'article imprime ; la latitude de chaque lieu contre celle que porte le nom de
 * son image HiRISE (ses quatre derniers chiffres) : une faute de frappe d'un degré s'y voit, et elle seule est corrigée (`TYPO`) ; l'image
 * sans le trou précède toujours l'image avec. Le nom des images CTX porte aussi leur lieu : quand il est à l'autre bout de la planète, la ligne
 * a reçu les dates d'un autre cratère, et la fiche ne donne pas de dates.
 *
 * La place des cratères photographiés de près est LUE SUR L'IMAGE LIVRÉE : le catalogue donne celle de la photo, à un ou deux kilomètres.
 * L'altitude de leur sol vient du relief de MOLA (un point par plage d'octets).
 *
 * `--refresh` relit les sources, `--check` compare le fichier livré. Cache : `.cache/mars-new-craters/`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache/mars-new-craters');
const OUT = join(ROOT, 'public/assets/mars-new-craters/craters.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const TABLE =
  'https://zenodo.org/api/records/6604912/files/Daubar_2022_catalog_tableS1.xlsx/content';
/** L'empreinte que Zenodo publie pour ce fichier. */
const TABLE_MD5 = '4d1b49c2e62785a1b4efb73b2040de4d';
const MOLA =
  'https://pds-geosciences.wustl.edu/mgs/urn-nasa-pds-mgs_mola_topography_derived/meg128/';
const NASA_2021 =
  'https://www.nasa.gov/missions/insight/nasas-insight-lander-detects-stunning-meteoroid-impact-on-mars/';
const NASA_2012 =
  'https://www.nasa.gov/news-release/nasa-mars-weather-camera-helps-find-new-crater-on-red-planet';
/** L'article (CC BY 4.0) ; son site oppose un contrôle anti-robot, son résumé se lit à Europe PMC. */
const RATE = 'https://doi.org/10.1038/s41550-024-02301-z';
const RATE_ABSTRACT =
  'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:10.1038/s41550-024-02301-z&format=json&resultType=core';

/** Ce que l'article imprime : 1 203 lieux, 58 % d'essaims. */
const COUNT = 1203;
const CLUSTER_PERCENT = 58;

/** Écrit 21,211 : l'image HiRISE est centrée à 22,19, et la photo CTX à 22 nord. */
const TYPO = { ESP_058977_2025: { was: 21.211, lat: 22.211 } };
/** Au-delà, degrés, l'image nommée n'est pas celle de ce lieu. */
const ELSEWHERE_DEG = 6;

/** Les cratères photographiés de près, leur centre lu sur l'image livrée (`scripts/imagery-tile-targets.json`). */
const CLOSE = {
  ESP_011425_1775: { lat: -2.35313, lon: -81.74184 },
  ESP_036059_1835: { lat: 3.33745, lon: -140.61787 },
  ESP_046707_2220: { lat: 41.45246, lon: 48.79126 },
  ESP_053745_1915: { lat: 11.31375, lon: 138.27813 },
};
const DECEMBER = {
  id: 'december-2021',
  lat: 35.11053,
  lon: -170.17238,
  metres: 150,
  depthMetres: 21,
  on: '2021-12-24',
};
const SAID = [
  {
    url: NASA_2021,
    said: [
      'blasted a crater roughly 492 feet (150 meters) across and 70 feet (21 meters) deep',
      'flew as far as 23 miles (37 kilometers) away',
      'The crater was formed Dec. 24, 2021',
      'spanned 16 to 39 feet (5 to 12 meters)',
    ],
  },
  {
    url: NASA_2012,
    said: [
      'darkened an area of the Martian surface about 5 miles (8 kilometers) across',
      'The largest crater is slightly elongated and spans 159 by 143 feet (48.5 by 43.5 meters)',
      'I was doing my usual weather monitoring and something caught my eye',
    ],
  },
  {
    url: RATE_ABSTRACT,
    said: ['280-360 craters', 'm diameter are formed globally per year'],
  },
];

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const stampFile = join(CACHE, 'retrieved.json');
const stamps = existsSync(stampFile)
  ? JSON.parse(readFileSync(stampFile, 'utf8'))
  : {};
const cached = async (name, url, range) => {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file) || !stamps[name]) {
    const answer = await fetch(url, {
      headers: {
        'user-agent': 'small-body-catalogue/1.0',
        ...(range ? { range: `bytes=${range[0]}-${range[1]}` } : {}),
      },
      signal: AbortSignal.timeout(120_000),
    });
    if (!answer.ok || (range && answer.status !== 206))
      fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    stamps[name] = new Date().toISOString().slice(0, 10);
    writeFileSync(stampFile, JSON.stringify(stamps, null, 2));
  }
  return readFileSync(file);
};
const plain = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|thinsp|#xa0|#160|#8201);/gi, ' ')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

// ── Le classeur : un ZIP de feuilles XML ───────────────────────────────────

function unzip(zip) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  let at = zip.readUInt32LE(end + 16);
  const files = new Map();
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const size = zip.readUInt32LE(at + 20);
    const [name, extra, comment] = [28, 30, 32].map((o) =>
      zip.readUInt16LE(at + o)
    );
    const local = zip.readUInt32LE(at + 42);
    const from =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const packed = zip.subarray(from, from + size);
    files.set(
      zip.toString('utf8', at + 46, at + 46 + name),
      zip.readUInt16LE(at + 10) === 0 ? packed : inflateRawSync(packed)
    );
    at += 46 + name + extra + comment;
  }
  return files;
}

function sheetRows(zip) {
  const files = unzip(zip);
  const text = (name) => files.get(name).toString('utf8');
  const words = [
    ...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map(([, si]) =>
    [...si.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(([, t]) => t).join('')
  );
  return [
    ...text('xl/worksheets/sheet1.xml').matchAll(/<row [\s\S]*?<\/row>/g),
  ].map(([row]) => {
    const cells = {};
    for (const [, column, attributes, value] of row.matchAll(
      /<c r="([A-Z]+)\d+"([^>]*)><v>([^<]*)<\/v>/g
    ))
      cells[column] = attributes.includes('t="s"')
        ? words[Number(value)]
        : value;
    return cells;
  });
}

/** Un jour d'Excel : le nombre de jours depuis le 30 décembre 1899. */
const isoDay = (serial) =>
  new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(serial)) * 86_400_000)
    .toISOString()
    .slice(0, 10);
const round = (n, digits) => Number(Number(n).toFixed(digits));
const east = (lon) => ((((Number(lon) + 180) % 360) + 360) % 360) - 180;

// ── Témoins ────────────────────────────────────────────────────────────────

/** « ESP_058977_2025 » : 202,5 degrés depuis le point le plus au sud de l'orbite... compté de 180, soit 22,5 nord. */
const namedLatitude = (id) => Number(id.slice(-4)) / 10 - 180;

/** « J09_048352_1914_XN_11N221W » : 11 nord, 221 ouest. Les caméras plus anciennes n'écrivent pas leur lieu. */
function namedPlace(image) {
  const m = /_(\d\d)([NS])(\d{3})W$/.exec(image);
  return m && !image.includes('_MA_')
    ? { lat: Number(m[1]) * (m[2] === 'N' ? 1 : -1), lon: east(-m[3]) }
    : null;
}
const RAD = Math.PI / 180;
const apartDeg = (a, b) =>
  Math.acos(
    Math.min(
      1,
      Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
        Math.cos(a.lat * RAD) *
          Math.cos(b.lat * RAD) *
          Math.cos((a.lon - b.lon) * RAD)
    )
  ) / RAD;

/**
 * L'altitude du sol, mètres au-dessus de l'ellipsoïde que dessine Galaxy : un nombre lu dans la grille de rayons de MOLA (128 par degré,
 * entiers de 16 bits, gros-boutistes, 0 = 3 396 km).
 */
async function groundMetres({ id, lat, lon }) {
  const top = lat > 0 ? 44 : 0;
  const west = Math.floor(((lon + 360) % 360) / 90) * 90;
  const name = `megr${String(top).padStart(2, '0')}n${String(west).padStart(3, '0')}hb`;
  const label = (await cached(`${name}.lbl`, `${MOLA}${name}.lbl`)).toString(
    'latin1'
  );
  const value = (key) =>
    Number(new RegExp(`\\n\\s*${key}\\s*=\\s*(-?[\\d.]+)`).exec(label)?.[1]);
  if (
    !/SAMPLE_TYPE\s*=\s*MSB_INTEGER/.test(label) ||
    value('OFFSET') !== 3_396_000 ||
    value('MAXIMUM_LATITUDE') !== top ||
    value('WESTERNMOST_LONGITUDE') !== west
  )
    fail(`${name} : étiquette inattendue`);
  const perDeg = value('MAP_RESOLUTION');
  const line = Math.floor((top - lat) * perDeg);
  const sample = Math.floor((((lon + 360) % 360) - west) * perDeg);
  const at = (line * value('LINE_SAMPLES') + sample) * 2;
  const raw = await cached(`relief-${id}.bin`, `${MOLA}${name}.img`, [
    at,
    at + 1,
  ]);
  const { radiiKm } = JSON.parse(
    readFileSync(
      join(ROOT, 'public/assets/height-tiles/mars/manifest.json'),
      'utf8'
    )
  ).figure;
  const [a, , c] = radiiKm;
  const ellipsoid =
    1 / Math.hypot(Math.cos(lat * RAD) / a, Math.sin(lat * RAD) / c);
  return Math.round(3_396_000 + raw.readInt16BE(0) - ellipsoid * 1000);
}

// ── Écriture ───────────────────────────────────────────────────────────────

async function build() {
  const table = await cached('catalog.xlsx', TABLE);
  const md5 = createHash('md5').update(table).digest('hex');
  if (md5 !== TABLE_MD5) fail(`le catalogue a changé : ${md5}`);
  const [head, ...lines] = sheetRows(table);
  // Les titres des deux colonnes sont échangés dans le fichier : la latitude y est « deg E ».
  if (
    !head.B?.startsWith('Latitude') ||
    !head.C?.startsWith('Longitude') ||
    head.P !== 'Before Image Date' ||
    head.S !== 'After Image Date' ||
    head.M !== 'Diameter (m)'
  )
    fail('colonnes inattendues');

  for (const [i, { url, said }] of SAID.entries()) {
    const raw = (await cached(`page-${i}.html`, url)).toString('utf8');
    // Un résumé en JSON contient des « < 60 m » qui ne sont pas des balises.
    const text = raw.startsWith('{') ? raw.replace(/\s+/g, ' ') : plain(raw);
    for (const sentence of said)
      if (!text.includes(sentence))
        fail(`${url} ne dit plus : « ${sentence} »`);
  }

  const landmarks = JSON.parse(
    readFileSync(join(ROOT, 'public/assets/gazetteer/mars.json'), 'utf8')
  ).filter(
    ({ type }) =>
      !/^(Albedo|Terra|Planitia|Planum|Vastitas|Vallis|Fossa|Dorsum)/.test(type)
  );
  const nearest = (place) =>
    landmarks.reduce((best, one) =>
      apartDeg(place, one) < apartDeg(place, best) ? one : best
    ).name;

  const craters = [];
  const undated = [];
  for (const row of lines) {
    const id = row.A;
    let lat = Number(row.B);
    const lon = east(row.C);
    const typo = TYPO[id];
    if (typo) {
      if (round(lat, 3) !== typo.was) fail(`${id} : la faute n'y est plus`);
      lat = typo.lat;
    }
    const gap = Math.abs(namedLatitude(id) - lat);
    if (!(gap < 0.7)) fail(`${id} : à ${gap.toFixed(2)}° de son image`);
    const metres = Number(row.M);
    if (!(metres > 0.5 && metres < 60)) fail(`${id} : ${row.M} m de large`);
    if (!/^(single|cluster)$/.test(row.G) || !/^(y|n|possible)$/.test(row.H))
      fail(`${id} : ${row.G}, ${row.H}`);
    const [from, to] = [row.P, row.S].map(isoDay);
    if (!(from < to) || from < '1976') fail(`${id} : du ${from} au ${to}`);
    const elsewhere = [row.O, row.R].some((image) => {
      const named = namedPlace(image ?? '');
      return named && apartDeg(named, { lat, lon }) > ELSEWHERE_DEG;
    });
    if (elsewhere) undated.push(id);
    const close = CLOSE[id];
    if (close && apartDeg(close, { lat, lon }) > 0.04)
      fail(`${id} : sa place sur l'image est à plus de 2 km du catalogue`);
    const place = close ?? { lat: round(lat, 4), lon: round(lon, 4) };
    craters.push({
      id,
      ...place,
      metres: round(metres, 1),
      ...(elsewhere ? {} : { from, to }),
      ...(row.G === 'cluster' ? { cluster: true } : {}),
      ...(row.H === 'n' ? {} : { ice: row.H === 'y' ? 'yes' : 'maybe' }),
      near: nearest(place),
      ...(close ? { groundMetres: await groundMetres({ id, ...place }) } : {}),
    });
  }
  const clusters = craters.filter(({ cluster }) => cluster).length;
  if (
    craters.length !== COUNT ||
    Math.round((clusters / COUNT) * 100) !== CLUSTER_PERCENT
  )
    fail(`${craters.length} lieux, ${clusters} essaims`);
  if (new Set(craters.map(({ id }) => id)).size !== COUNT) fail('doublon');
  const { on, ...december } = DECEMBER;
  craters.push({
    ...december,
    from: on,
    to: on,
    ice: 'yes',
    near: nearest(DECEMBER),
    groundMetres: await groundMetres(DECEMBER),
  });
  console.log(
    `${COUNT} cratères (${clusters} essaims, ${undated.length} sans date sûre : ${undated.join(', ')}), et celui du ${on}`
  );
  return {
    retrieved: Object.values(stamps).sort().at(-1),
    source: {
      title: 'New Craters on Mars: An Updated Catalog',
      publisher: 'Daubar et al., 2022',
      url: 'https://doi.org/10.5281/zenodo.6604912',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    pages: { december: NASA_2021, weather: NASA_2012, rate: RATE },
    counts: {
      catalogue: COUNT,
      clusters,
      ice: craters.filter(({ ice }) => ice === 'yes').length,
      undated: undated.length,
    },
    /** Trous de plus de 8 m, sur toute la planète, par an (Zenhäusern et al. 2024). */
    perYear: [280, 360],
    craters,
  };
}

const text = `${JSON.stringify(await build())}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/mars-new-craters/craters.json est périmé');
  console.log('public/assets/mars-new-craters/craters.json à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit : ${text.length} o`);
}

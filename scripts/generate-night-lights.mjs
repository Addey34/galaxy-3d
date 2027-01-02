/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LES LUMIÈRES DE LA NUIT DEPUIS 1992 (`pnpm nightlights:generate`, lot 84).
 *
 * « Harmonized Nighttime Lights, 1992-2025 » (Chiovelli, Michalopoulos, Papaioannou et Regan, Zenodo 20558766, CC BY 4.0) : une carte par an au
 * demi-kilomètre, deux familles de satellites (DMSP, puis VIIRS) raccordées, halos et saturation corrigés. On ne lit que les années dont on a
 * besoin dans l'archive, par plages d'octets (0,8 Go en tout), et on les réduit à des cases de 5 minutes d'arc, seules gardées en cache.
 *
 * Onze périodes de trois ans (la dernière de quatre) : les satellites se relaient et une année seule tremble de 10 %.
 * Écrit `public/assets/night-lights/` : `lights-AAAA.webp` (racine de la lumière moyenne d'une case, 0 = nuit noire), `lands.webp` (le pays de
 * chaque case, Natural Earth, la Crimée laissée sans pays) et `index.json` (la lumière de chaque pays à chaque période).
 *
 * Témoins : la Terre s'éclaire d'une période à l'autre sans marche au changement de satellite ; la Syrie et l'Ukraine s'éteignent pendant leur
 * guerre ; la Corée du Nord reste cinquante fois moins éclairée que celle du Sud.
 * `--refresh` relit la source, `--check` compare sans écrire. Cache : `.cache/night-lights/`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync, inflateRawSync } from 'node:zlib';
import sharp from 'sharp';
import { paintCountries } from './lib/country-grid.mjs';
import { eachRow } from './lib/tiff-strips.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/night-lights');
const OUT = join(ROOT, 'public/assets/night-lights');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const RECORD = 'https://zenodo.org/api/records/20558766';
const ARCHIVE = `${RECORD}/files/bloomtopcode_fix.zip/content`;
const PERIODS = [
  [1992, 1994],
  [1995, 1997],
  [1998, 2000],
  [2001, 2003],
  [2004, 2006],
  [2007, 2009],
  [2010, 2012],
  [2013, 2015],
  [2016, 2018],
  [2019, 2021],
  [2022, 2025],
];
/** La source : 30 secondes d'arc, de 75° nord à 56° sud ; une case de la carte en réunit dix sur dix. */
const SOURCE = { columns: 43201, rows: 15709, north: 75 };
const SIDE = 10;
const COLUMNS = 4320;
const CELLS = COLUMNS / 360;
const ROWS = Math.ceil(SOURCE.rows / SIDE);
/** Les lignes de la grille du monde au-dessus de la carte. */
const TOP = (90 - SOURCE.north) * CELLS;
const COASTS =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson';
/** La lumière moyenne d'une case qui donne le blanc. */
const FULL = 160;
/** La Crimée : annexée par la Russie, ukrainienne pour l'ONU. Sa lumière n'est comptée à personne. */
const DISPUTED = {
  code: 'RU',
  south: 44.2,
  north: 46.2,
  west: 32.4,
  east: 36.65,
};

/** Ce que la visite et la fiche racontent, cherché dans la page citée. */
const PAGES = {
  milkyWay: {
    url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4928945/fullTextXML',
    show: 'https://doi.org/10.1126/sciadv.1600377',
    says: ['more than one-third of humanity'],
  },
  blue: {
    url: 'https://www.eurekalert.org/news-releases/928341',
    says: ['at least 49% over 25 years', 'blind to this blue light'],
  },
  france: {
    url: 'https://www.statistiques.developpement-durable.gouv.fr/la-pollution-lumineuse-en-france-en-2023-0',
    says: ['en baisse de 19 % par rapport à 2014'],
  },
  india: {
    url: 'https://svs.gsfc.nasa.gov/31099',
    says: ["rapid electrification of india's rural settlements"],
  },
  syria: {
    url: 'https://www.hrw.org/news/2015/03/12/syria-83-lights-extinguished-after-4-years-crisis',
    says: ['fallen by 83% since march 2011'],
  },
  ukraine: {
    url: 'https://www.npr.org/2025/04/05/nx-s1-5299206/ukraine-war-night-darkness',
    says: ['cities turn off streetlights', 'power plants are destroyed'],
  },
};

const today = () => new Date().toISOString().slice(0, 10);
async function ask(url, headers = {}) {
  let why;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const got = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0', ...headers },
        signal: AbortSignal.timeout(300_000),
      });
      if (got.ok) return got;
      why = `HTTP ${got.status}`;
    } catch (error) {
      why = String(error);
    }
    await new Promise((done) => setTimeout(done, 3000 * (attempt + 1)));
  }
  throw new Error(`${url} : ${why}`);
}
const range = async (from, to) =>
  ask(ARCHIVE, { range: `bytes=${from}-${to}` });

/** Ce que contient l'archive : chaque année, sa place et sa taille. */
async function listing() {
  const size = Number(
    (await range(0, 0)).headers.get('content-range').split('/')[1]
  );
  const tail = Buffer.from(
    await (await range(size - 65_536, size - 1)).arrayBuffer()
  );
  const found = new Map();
  for (let at = 0; (at = tail.indexOf('PK\x01\x02', at, 'latin1')) >= 0;) {
    const name = tail.toString(
      'utf8',
      at + 46,
      at + 46 + tail.readUInt16LE(at + 28)
    );
    const year = /^bloomtopcode_fix\/DMSP(\d{4})_bltcfix\.tif$/.exec(name)?.[1];
    if (year)
      found.set(Number(year), {
        size: tail.readUInt32LE(at + 20),
        from: tail.readUInt32LE(at + 42),
      });
    at += 46;
  }
  return found;
}

let files = null;
/** La lumière d'une année, additionnée par case de 5 minutes d'arc. */
async function cellsOf(year) {
  const kept = join(CACHE, `cells-${year}.f32.gz`);
  if (!refresh && existsSync(kept)) {
    const bytes = gunzipSync(readFileSync(kept));
    return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  }
  const raw = join(CACHE, `bloomtopcode_fix-${year}.tif`);
  let tiff;
  if (!refresh && existsSync(raw)) tiff = readFileSync(raw);
  else {
    files ??= await listing();
    const { from, size } = files.get(year);
    const zip = Buffer.from(
      await (await range(from, from + size + 400)).arrayBuffer()
    );
    const start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
    tiff = inflateRawSync(zip.subarray(start, start + size));
  }
  const cells = new Float32Array(COLUMNS * ROWS);
  const { columns, rows, north } = eachRow(tiff, String(year), (line, y) => {
    const row = Math.floor(y / SIDE) * COLUMNS;
    // La dernière colonne répète la première.
    for (let x = 0; x < COLUMNS * SIDE; x++)
      if (line[x] > 0) cells[row + Math.floor(x / SIDE)] += line[x];
  });
  if (
    columns !== SOURCE.columns ||
    rows !== SOURCE.rows ||
    north !== SOURCE.north
  )
    throw new Error(`${year} : autre grille que prévu`);
  writeFileSync(kept, gzipSync(Buffer.from(cells.buffer)));
  return cells;
}

mkdirSync(CACHE, { recursive: true });
const recordFile = join(CACHE, 'record.json');
if (refresh || !existsSync(recordFile)) {
  const { metadata } = await (await ask(RECORD)).json();
  const pages = {};
  for (const [key, { url, says }] of Object.entries(PAGES)) {
    const text = (await (await ask(url)).text())
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(#0?39|#x27|rsquo|#8217|apos);|’/g, "'")
      .replace(/(&nbsp;|\s)+/g, ' ')
      .toLowerCase();
    for (const said of says)
      if (!text.includes(said)) throw new Error(`« ${said} » absent de ${url}`);
    pages[key] = today();
  }
  writeFileSync(
    recordFile,
    JSON.stringify({
      retrieved: today(),
      licence: metadata.license?.id,
      title: metadata.title,
      pages,
    })
  );
}
const record = JSON.parse(readFileSync(recordFile, 'utf8'));
if (record.licence !== 'cc-by-4.0')
  throw new Error(`licence changée : ${record.licence}`);

const shapes = join(CACHE, 'countries.geojson');
if (refresh || !existsSync(shapes))
  writeFileSync(shapes, Buffer.from(await (await ask(COASTS)).arrayBuffer()));
const { countries, paint } = paintCountries(
  JSON.parse(readFileSync(shapes, 'utf8')),
  COLUMNS,
  COLUMNS / 2
);
/** Le pays de chaque case de la carte des lumières, du nord au sud. */
const lands = new Uint8Array(COLUMNS * ROWS);
for (let row = 0; row < ROWS; row++) {
  const from = (COLUMNS / 2 - 1 - (row + TOP)) * COLUMNS;
  lands.set(paint.subarray(from, from + COLUMNS), row * COLUMNS);
}
const disputed = countries.indexOf(DISPUTED.code) + 1;
for (let row = 0; row < ROWS; row++)
  for (let x = 0; x < COLUMNS; x++) {
    const lat = SOURCE.north - (row + 0.5) / CELLS;
    const lon = (x + 0.5) / CELLS - 180;
    if (
      lands[row * COLUMNS + x] === disputed &&
      lat > DISPUTED.south &&
      lat < DISPUTED.north &&
      lon > DISPUTED.west &&
      lon < DISPUTED.east
    )
      lands[row * COLUMNS + x] = 255;
  }
/** Un port éclaire aussi la case d'à côté, qui est de l'eau : elle compte avec la terre la plus proche, à une case près. */
const shores = lands.slice();
for (let row = 1; row < ROWS - 1; row++)
  for (let x = 0; x < COLUMNS; x++) {
    const at = row * COLUMNS + x;
    if (lands[at]) continue;
    for (const [dy, dx] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]) {
      const near = lands[(row + dy) * COLUMNS + ((x + dx + COLUMNS) % COLUMNS)];
      if (!near) continue;
      shores[at] = near;
      break;
    }
  }

const world = [];
const byCountry = countries.map(() => []);
const images = [];
for (const [first, last] of PERIODS) {
  const years = Array.from({ length: last - first + 1 }, (_, k) => first + k);
  const sum = new Float32Array(COLUMNS * ROWS);
  for (const year of years) {
    const cells = await cellsOf(year);
    for (let i = 0; i < sum.length; i++) sum[i] += cells[i] / years.length;
  }
  const totals = new Float64Array(countries.length + 1);
  let all = 0;
  const bytes = Buffer.alloc(sum.length);
  for (let row = 0; row < ROWS; row++) {
    const lat = SOURCE.north - ((row + 0.5) * SIDE) / 120;
    const weight = Math.cos((lat * Math.PI) / 180);
    for (let x = 0; x < COLUMNS; x++) {
      const light = sum[row * COLUMNS + x];
      if (!light) continue;
      bytes[row * COLUMNS + x] = Math.min(
        255,
        Math.round(255 * Math.sqrt(light / (SIDE * SIDE) / FULL))
      );
      all += light * weight;
      const land = shores[row * COLUMNS + x];
      if (land && land !== 255) totals[land] += light * weight;
    }
  }
  world.push(all);
  countries.forEach((_, k) => byCountry[k].push(totals[k + 1]));
  const image = await sharp(bytes, {
    raw: { width: COLUMNS, height: ROWS, channels: 1 },
  })
    .webp({ quality: 90, effort: 6, smartSubsample: false })
    .toBuffer();
  images.push([`lights-${first}.webp`, image]);
}

const of = (code) => byCountry[countries.indexOf(code)];
const say = (code, list) =>
  console.log(code, list.map((v) => (v / list[0]).toFixed(2)).join(' '));
say('monde', world);
for (const code of ['IN', 'CN', 'US', 'FR', 'SY', 'UA', 'KR', 'KP', 'AE', 'VE'])
  say(code, of(code));
if (
  world.some(
    (v, k) => k > 0 && (v < world[k - 1] * 0.94 || v > world[k - 1] * 1.3)
  )
)
  throw new Error('témoin : une marche dans la lumière du monde');
// Écrits à l'endroit : une valeur absente échoue elle aussi.
if (!(of('SY')[7] < of('SY')[6] * 0.6)) throw new Error('témoin : Syrie');
if (!(of('UA')[10] < of('UA')[9] * 0.7)) throw new Error('témoin : Ukraine');
// Le ministère français mesure autrement, et trouve 19 % de moins entre 2014 et 2023.
if (!(Math.abs(of('FR')[10] / of('FR')[7] - 0.81) < 0.05))
  throw new Error('témoin : France');
if (!(of('KP')[10] * 50 < of('KR')[10])) throw new Error('témoin : Corées');

/** Trois chiffres, et rien sous un millionième du monde : un îlot sans lumière ne fait pas une courbe. */
const unit = world[0] / 1e6;
const index = {
  retrieved: record.retrieved,
  source: 'https://doi.org/10.5281/zenodo.20558766',
  paper: 'https://doi.org/10.1093/ej/ueaf134',
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([key, { url, show }]) => [key, show ?? url])
  ),
  periods: PERIODS,
  north: SOURCE.north,
  south: Number((SOURCE.north - (ROWS * SIDE) / 120).toFixed(6)),
  lands: {
    columns: COLUMNS,
    rows: ROWS,
    count: 1,
    mean: lands.reduce((a, b) => a + b, 0) / lands.length,
  },
  world: world.map((v) => Math.round(v / unit)),
  countries,
  lights: byCountry.map((list) => list.map((v) => Math.round(v / unit))),
};
const land = await sharp(lands, {
  raw: { width: COLUMNS, height: ROWS, channels: 1 },
})
  .webp({ lossless: true, effort: 6 })
  .toBuffer();
const outputs = [
  ...images,
  ['lands.webp', land],
  ['index.json', Buffer.from(JSON.stringify(index))],
];
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of outputs) {
  const path = join(OUT, name);
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(bytes)) {
      console.error(`${name} ne correspond plus à sa source`);
      process.exitCode = 1;
    }
  } else writeFileSync(path, bytes);
}
console.log(
  outputs.map(([name, bytes]) => `${name} ${bytes.length}`).join(' ; ')
);
